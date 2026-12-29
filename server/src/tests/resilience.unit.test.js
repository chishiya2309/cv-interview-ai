import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  classifyTelemetryErrorCode,
  computeBackoffDelayMs,
  generateStructuredOutput,
  MAX_RETRY_AFTER_MS,
} from '../ai/gateway/llm.gateway.js';
import { resolveAccountRateLimitKey } from '../middlewares/rateLimit.middleware.js';
import { AppError } from '../utils/AppError.js';
import { signAccessToken } from '../utils/token.js';

describe('Day 14 Resilience — Exponential Backoff & Per-Account Key Unit Tests', () => {
  it('computes 1s -> 2s -> 4s exponential backoff with jitter and respects capped Retry-After', () => {
    // Deterministic randomFn = 0.5 -> jitter = floor(0.5 * 251) = 125ms
    expect(computeBackoffDelayMs(0, null, () => 0.5)).toBe(1125);
    expect(computeBackoffDelayMs(1, null, () => 0.5)).toBe(2125);
    expect(computeBackoffDelayMs(2, null, () => 0.5)).toBe(4125);

    // Retry-After overrides base backoff when present
    expect(computeBackoffDelayMs(0, 3500, () => 0.5)).toBe(3500);
    // Capped at MAX_RETRY_AFTER_MS (10_000ms)
    expect(computeBackoffDelayMs(0, 60_000, () => 0.5)).toBe(MAX_RETRY_AFTER_MS);
  });

  it('classifies LLM provider errors into canonical Admin telemetry error codes', () => {
    const err429 = Object.assign(new Error('Too Many Requests'), { status: 429 });
    const err500 = Object.assign(new Error('Internal Server Error'), { status: 500 });
    const errTimeout = new AppError(504, 'AI_TIMEOUT', 'Timeout');
    const errZod = new AppError(502, 'ZOD_VALIDATION_ERROR', 'Bad schema');

    expect(classifyTelemetryErrorCode(err429)).toBe('429_RATE_LIMIT');
    expect(classifyTelemetryErrorCode(err500)).toBe('500_PROVIDER_ERROR');
    expect(classifyTelemetryErrorCode(errTimeout)).toBe('504_TIMEOUT');
    expect(classifyTelemetryErrorCode(errZod)).toBe('ZOD_VALIDATION_ERROR');
  });

  it('retries 429 and 500 errors with exponential backoff and succeeds on 3rd attempt', async () => {
    const observedDelays = [];
    let calls = 0;

    const fakeProvider = async () => {
      calls += 1;
      if (calls === 1) {
        const e = new Error('HTTP 429 rate limit');
        e.status = 429;
        e.retryAfterMs = 1500;
        throw e;
      }
      if (calls === 2) {
        const e = new Error('HTTP 500 internal error');
        e.status = 500;
        throw e;
      }
      return {
        provider: 'mock',
        model: 'test-model',
        rawText: JSON.stringify({ ok: true }),
        promptTokens: 50,
        completionTokens: 20,
      };
    };

    const result = await generateStructuredOutput({
      taskType: 'CV_ANALYZE',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      jsonSchema: { type: 'object' },
      zodSchema: z.object({ ok: z.boolean() }),
      providerFn: fakeProvider,
      sleepFn: async (ms) => {
        observedDelays.push(ms);
      },
    });

    expect(result).toEqual({ ok: true });
    expect(calls).toBe(3);
    expect(observedDelays).toHaveLength(2);
    expect(observedDelays[0]).toBe(1500); // Honored Retry-After on 429
    expect(observedDelays[1]).toBeGreaterThanOrEqual(2000); // Attempt 1 base 2000ms + jitter
    expect(observedDelays[1]).toBeLessThanOrEqual(2250);
  });

  it('retries once on AI_TIMEOUT when only a single provider is configured and succeeds on 2nd attempt', async () => {
    const observedDelays = [];
    let calls = 0;

    const fakeProvider = async () => {
      calls += 1;
      if (calls === 1) {
        throw new AppError(504, 'AI_TIMEOUT', 'Timeout');
      }
      return {
        provider: 'openai_compatible',
        model: 'claude-haiku-4-5',
        rawText: JSON.stringify({ ok: true }),
        promptTokens: 40,
        completionTokens: 15,
      };
    };

    const result = await generateStructuredOutput({
      taskType: 'CV_ANALYZE',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      jsonSchema: { type: 'object' },
      zodSchema: z.object({ ok: z.boolean() }),
      providerChain: [{ provider: 'openai_compatible', model: 'claude-haiku-4-5' }],
      providerFn: fakeProvider,
      sleepFn: async (ms) => {
        observedDelays.push(ms);
      },
    });

    expect(result).toEqual({ ok: true });
    expect(calls).toBe(2);
    expect(observedDelays).toEqual([1000]);
  });

  it('throws 504 AI_TIMEOUT after exhausting single-provider timeout retry', async () => {
    let calls = 0;

    const fakeProvider = async () => {
      calls += 1;
      throw new AppError(504, 'AI_TIMEOUT', 'Timeout');
    };

    await expect(
      generateStructuredOutput({
        taskType: 'PDF_PARSE',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        jsonSchema: { type: 'object' },
        zodSchema: z.object({ ok: z.boolean() }),
        providerChain: [{ provider: 'openai_compatible', model: 'claude-haiku-4-5' }],
        providerFn: fakeProvider,
        sleepFn: async () => {},
      })
    ).rejects.toMatchObject({ statusCode: 504, code: 'AI_TIMEOUT' });

    expect(calls).toBe(2);
  });

  it('fails over immediately to secondary provider when primary times out', async () => {
    const calledProviders = [];

    const fakeProvider = async (_params, target) => {
      calledProviders.push(target.provider);
      if (target.provider === 'openai_compatible') {
        throw new AppError(504, 'AI_TIMEOUT', 'Primary hung');
      }
      return {
        provider: target.provider,
        model: target.model,
        rawText: JSON.stringify({ ok: true }),
        promptTokens: 30,
        completionTokens: 10,
      };
    };

    const result = await generateStructuredOutput({
      taskType: 'CV_ANALYZE',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      jsonSchema: { type: 'object' },
      zodSchema: z.object({ ok: z.boolean() }),
      providerChain: [
        { provider: 'openai_compatible', model: 'claude-haiku-4-5' },
        { provider: 'gemini', model: 'gemini-2.5-flash' },
      ],
      providerFn: fakeProvider,
      sleepFn: async () => {},
    });

    expect(result).toEqual({ ok: true });
    expect(calledProviders).toEqual(['openai_compatible', 'gemini']);
  });

  it('resolves per-account rate limit key from Bearer JWT even before requireAuth runs', () => {
    const token = signAccessToken({ id: 'user_abc_123', role: 'candidate' });
    const reqWithToken = {
      ip: '127.0.0.1',
      headers: { authorization: `Bearer ${token}` },
    };
    const reqAnonymous = {
      ip: '10.0.0.5',
      headers: {},
    };

    expect(resolveAccountRateLimitKey(reqWithToken)).toBe('user:user_abc_123');
    expect(resolveAccountRateLimitKey(reqAnonymous)).toBe('ip:10.0.0.5');
  });
});
