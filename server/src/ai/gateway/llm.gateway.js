import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { callGeminiStructured } from './gemini.adapter.js';
import { callOpenAiCompatibleStructured } from './openaiCompatible.adapter.js';
import { callMockStructured } from './mock.adapter.js';
import { recordAiTelemetry } from './telemetry.logger.js';

export const RETRY_BASE_DELAYS_MS = [1000, 2000, 4000];
export const MAX_RETRY_AFTER_MS = 10_000;
export const MAX_JITTER_MS = 250;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Compute Exponential Backoff delay with jitter (1s -> 2s -> 4s + 0..250ms),
 * prioritizing upstream HTTP 429 Retry-After header when provided (capped at 10s).
 */
export function computeBackoffDelayMs(
  attempt,
  retryAfterMs = null,
  randomFn = Math.random
) {
  if (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return Math.min(Math.round(retryAfterMs), MAX_RETRY_AFTER_MS);
  }
  const base =
    RETRY_BASE_DELAYS_MS[attempt] ??
    RETRY_BASE_DELAYS_MS[RETRY_BASE_DELAYS_MS.length - 1];
  const jitter = Math.floor(randomFn() * (MAX_JITTER_MS + 1));
  return base + jitter;
}

export function isRetryableProviderError(err) {
  const status = Number(err?.status || err?.statusCode || err?.code);
  if ([429, 500, 502, 503, 504].includes(status)) {
    return true;
  }
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('429') || msg.includes('rate limit') || msg.includes('overloaded');
}

export function classifyTelemetryErrorCode(err) {
  if (err instanceof AppError) {
    if (err.code === 'AI_TIMEOUT') return '504_TIMEOUT';
    return err.code;
  }
  const status = Number(err?.status || err?.statusCode || err?.code);
  if (status === 429) return '429_RATE_LIMIT';
  if ([500, 502, 503, 504].includes(status)) return '500_PROVIDER_ERROR';
  const msg = String(err?.message || '').toLowerCase();
  if (msg.includes('429') || msg.includes('rate limit')) return '429_RATE_LIMIT';
  if (msg.includes('overloaded') || msg.includes('503') || msg.includes('500')) {
    return '500_PROVIDER_ERROR';
  }
  return 'AI_PROVIDER_ERROR';
}

function resolveActiveProvider() {
  if (env.NODE_ENV === 'test' || env.LLM_PROVIDER === 'mock') {
    return { provider: 'mock', model: 'mock-deterministic-v1' };
  }
  if (env.LLM_PROVIDER === 'openai_compatible' && env.OPENAI_COMPAT_API_KEY) {
    return { provider: 'openai_compatible', model: env.OPENAI_COMPAT_MODEL };
  }
  if (env.LLM_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
    return { provider: 'gemini', model: env.GEMINI_MODEL };
  }
  // Safe fallback if no API key configured yet
  return { provider: 'mock', model: 'mock-deterministic-v1' };
}

function stripJsonCodeFences(raw = '') {
  const trimmed = String(raw || '').trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) {
    return fenced[1].trim();
  }
  return trimmed;
}

async function invokeProviderWithTimeout(params, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const active = resolveActiveProvider();
  try {
    if (active.provider === 'mock') {
      return await callMockStructured(params);
    }
    if (active.provider === 'openai_compatible') {
      return await callOpenAiCompatibleStructured({
        ...params,
        signal: controller.signal,
      });
    }
    return await callGeminiStructured({ ...params, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new AppError(
        504,
        'AI_TIMEOUT',
        'Hệ thống AI phản hồi quá thời gian cho phép. Dữ liệu của bạn vẫn được giữ nguyên, vui lòng thử lại.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Provider-agnostic Structured Output Gateway with:
 * - Timeout protection (AbortController)
 * - Exponential Backoff retry (1s -> 3s) for 429/5xx
 * - Strict Zod validation + 1-shot Schema Repair Loop (NFR-04)
 * - Async Zero-PII Telemetry logging (NFR-03)
 */
export async function generateStructuredOutput({
  userId = null,
  taskType,
  systemPrompt,
  userPrompt,
  jsonSchema,
  zodSchema,
  inlinePdfBuffer = null,
  timeoutMs = 30_000,
  pdfExtractionOutcome = null,
  injectionSuspected = false,
  sleepFn = null,
  providerFn = null,
}) {
  // Hard architectural invariant (Verification Gate 3): 100% of LLM calls MUST pass through Zod
  if (!zodSchema || typeof zodSchema.safeParse !== 'function') {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'Thiếu lược đồ kiểm chứng Zod (zodSchema) cho lệnh gọi LLM.'
    );
  }

  const startedAt = Date.now();
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let retryCount = 0;
  const active = resolveActiveProvider();
  let lastProvider = active.provider;
  let lastModel = active.model;

  const callWithRetry = async (promptText) => {
    let lastErr = null;
    for (let attempt = 0; attempt <= RETRY_BASE_DELAYS_MS.length; attempt += 1) {
      try {
        const invokeParams = {
          taskType,
          systemPrompt,
          userPrompt: promptText,
          jsonSchema,
          inlinePdfBuffer,
        };
        const res = providerFn
          ? await providerFn(invokeParams)
          : await invokeProviderWithTimeout(invokeParams, timeoutMs);
        lastProvider = res.provider;
        lastModel = res.model;
        totalPromptTokens += res.promptTokens || 0;
        totalCompletionTokens += res.completionTokens || 0;
        return res.rawText;
      } catch (err) {
        lastErr = err;
        if (err instanceof AppError && err.code === 'AI_TIMEOUT') {
          throw err;
        }
        if (attempt < RETRY_BASE_DELAYS_MS.length && isRetryableProviderError(err)) {
          retryCount += 1;
          const delayMs = computeBackoffDelayMs(attempt, err?.retryAfterMs);
          if (sleepFn) {
            await sleepFn(delayMs);
          } else {
            await sleep(env.NODE_ENV === 'test' ? 10 : delayMs);
          }
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  };

  try {
    const firstRaw = await callWithRetry(userPrompt);

    let firstParseError = null;
    try {
      const parsedJson = JSON.parse(stripJsonCodeFences(firstRaw));
      const validated = zodSchema.safeParse(parsedJson);
      if (validated.success) {
        await recordAiTelemetry({
          userId,
          taskType,
          provider: lastProvider,
          model: lastModel,
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
          latencyMs: Date.now() - startedAt,
          status: 'SUCCESS',
          zodFirstPassSuccess: true,
          retryCount,
          pdfExtractionOutcome,
          injectionSuspected,
        });
        return validated.data;
      }
      firstParseError = validated.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
    } catch (jsonErr) {
      firstParseError = `Invalid JSON syntax: ${jsonErr.message}`;
    }

    // 1-Shot Zod Schema Repair Call (AI_ARCHITECTURE.md §3.2)
    retryCount += 1;
    const repairPrompt = `${userPrompt}\n\n[SCHEMA_REPAIR_INSTRUCTION]\nPhản hồi JSON trước đó bị lỗi lược đồ: ${firstParseError}.\nHãy trả về lại ĐÚNG 1 đối tượng JSON hợp lệ khớp hoàn toàn với schema đã yêu cầu, không thêm văn bản ngoài JSON.`;

    const repairedRaw = await callWithRetry(repairPrompt);
    const repairedJson = JSON.parse(stripJsonCodeFences(repairedRaw));
    const repairedValidated = zodSchema.safeParse(repairedJson);

    if (!repairedValidated.success) {
      throw new AppError(
        502,
        'ZOD_VALIDATION_ERROR',
        'Hệ thống AI trả về dữ liệu chưa đúng định dạng chuẩn. Lượt sử dụng (nếu có) đã được tự động hoàn lại.'
      );
    }

    await recordAiTelemetry({
      userId,
      taskType,
      provider: lastProvider,
      model: lastModel,
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      latencyMs: Date.now() - startedAt,
      status: 'SUCCESS',
      zodFirstPassSuccess: false,
      retryCount,
      pdfExtractionOutcome,
      injectionSuspected,
    });

    return repairedValidated.data;
  } catch (err) {
    const errorCode = classifyTelemetryErrorCode(err);

    await recordAiTelemetry({
      userId,
      taskType,
      provider: lastProvider,
      model: lastModel,
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      latencyMs: Date.now() - startedAt,
      status: 'FAILED',
      errorCode,
      zodFirstPassSuccess: errorCode === 'ZOD_VALIDATION_ERROR' ? false : null,
      retryCount,
      pdfExtractionOutcome,
      injectionSuspected,
    });

    if (err instanceof AppError && err.code === 'AI_TIMEOUT') {
      throw err;
    }

    throw new AppError(
      502,
      'AI_PROVIDER_ERROR',
      'Hệ thống AI tạm thời quá tải hoặc gặp sự cố định dạng. Dữ liệu của bạn vẫn được giữ nguyên và lượt sử dụng (nếu có) đã được tự động hoàn lại.'
    );
  }
}
