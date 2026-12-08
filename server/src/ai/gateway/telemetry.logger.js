import { AiTelemetryLog } from '../../models/AiTelemetryLog.model.js';

// Approximate USD cost per 1M tokens by model family (used for Admin Observability estimates)
const MODEL_PRICING = {
  'claude-haiku-4-5': { input: 0.8, output: 4.0 },
  'gemini-2.5-flash': { input: 0.15, output: 0.6 },
};

export function estimateCostUsd(
  promptTokens = 0,
  completionTokens = 0,
  model = 'gemini-2.5-flash'
) {
  const rates = MODEL_PRICING[model] || MODEL_PRICING['gemini-2.5-flash'];
  const cost =
    (promptTokens / 1_000_000) * rates.input +
    (completionTokens / 1_000_000) * rates.output;
  return Number(cost.toFixed(6));
}

/**
 * Strictly Zero-PII telemetry logger (NFR-03).
 * Never accepts or persists CV text, JD text, or interview conversation content.
 */
export async function recordAiTelemetry({
  userId = null,
  taskType,
  provider,
  model,
  promptTokens = 0,
  completionTokens = 0,
  latencyMs = 0,
  status,
  errorCode = null,
  zodFirstPassSuccess = null,
  retryCount = 0,
  pdfExtractionOutcome = null,
  injectionSuspected = false,
}) {
  try {
    await AiTelemetryLog.create({
      userId,
      taskType,
      provider,
      model,
      promptTokens,
      completionTokens,
      estimatedCostUsd: estimateCostUsd(promptTokens, completionTokens, model),
      latencyMs,
      status,
      errorCode,
      zodFirstPassSuccess,
      retryCount,
      pdfExtractionOutcome,
      injectionSuspected: Boolean(injectionSuspected),
    });
  } catch {
    // Telemetry failure must never break the user's primary workflow
  }
}
