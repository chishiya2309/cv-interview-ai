import { DailyQuotaUsage } from '../models/DailyQuotaUsage.model.js';
import { SystemConfig } from '../models/SystemConfig.model.js';
import { User } from '../models/User.model.js';
import { DEFAULT_SYSTEM_CONFIG } from '../seeds/seedInitialData.js';
import { AppError } from './AppError.js';
import { getVietnamDateKey, getVietnamNextResetIso } from './dateKey.js';

const QUOTA_FIELD_MAP = {
  cvAnalyze: {
    usageField: 'cvAnalyzeUsed',
    overrideField: 'dailyCvQuota',
    defaultField: 'defaultDailyCvQuota',
    label: 'phân tích CV–JD',
  },
  interview: {
    usageField: 'interviewUsed',
    overrideField: 'dailyInterviewQuota',
    defaultField: 'defaultDailyInterviewQuota',
    label: 'khởi tạo phiên phỏng vấn',
  },
  pdfParse: {
    usageField: 'pdfParseUsed',
    overrideField: 'dailyParseQuota',
    defaultField: 'defaultDailyParseQuota',
    label: 'tải và bóc tách CV',
  },
};

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

async function getEffectiveLimit(userId, quotaType) {
  const meta = QUOTA_FIELD_MAP[quotaType];
  const [user, config] = await Promise.all([
    User.findById(userId, { customQuotaOverride: 1 }).lean(),
    SystemConfig.findById('GLOBAL_CONFIG', { quotas: 1 }).lean(),
  ]);

  const override = user?.customQuotaOverride?.[meta.overrideField];
  const defaultLimit =
    config?.quotas?.[meta.defaultField] ??
    DEFAULT_SYSTEM_CONFIG.quotas[meta.defaultField];

  return override ?? defaultLimit;
}

/**
 * Atomic 2-step Reserve (DB_SCHEMA.md §3.1 — prevents upsert E11000 race condition).
 */
export async function reserveDailyQuota(userId, quotaType) {
  const meta = QUOTA_FIELD_MAP[quotaType];
  if (!meta) {
    throw new Error(`Unknown quotaType: ${quotaType}`);
  }

  const dateKey = getVietnamDateKey();
  const limit = await getEffectiveLimit(userId, quotaType);

  // Step 1: Idempotently ensure today's document exists
  await DailyQuotaUsage.updateOne(
    { userId, dateKey },
    {
      $setOnInsert: {
        cvAnalyzeUsed: 0,
        interviewUsed: 0,
        pdfParseUsed: 0,
        expiresAt: new Date(Date.now() + NINETY_DAYS_MS),
      },
    },
    { upsert: true }
  );

  // Step 2: Atomic conditional increment
  const reserved = await DailyQuotaUsage.findOneAndUpdate(
    { userId, dateKey, [meta.usageField]: { $lt: limit } },
    { $inc: { [meta.usageField]: 1 } },
    { new: true }
  ).lean();

  if (!reserved) {
    const current = await DailyQuotaUsage.findOne({ userId, dateKey }).lean();
    const used = current?.[meta.usageField] ?? limit;
    const resetsAt = getVietnamNextResetIso();

    throw new AppError(
      429,
      'DAILY_QUOTA_EXCEEDED',
      `Bạn đã dùng hết ${limit} lượt ${meta.label} hôm nay. Hạn mức sẽ làm mới lúc 00:00 (GMT+7).`,
      {
        quotaType,
        used,
        limit,
        remaining: Math.max(0, limit - used),
        resetsAt,
      }
    );
  }

  const used = reserved[meta.usageField];
  return {
    dateKey,
    quotaType,
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

/**
 * Phase 3: Atomic Refund when LLM/Zod/System fails (EC-QTA-02).
 */
export async function refundDailyQuota(userId, quotaType, dateKey) {
  const meta = QUOTA_FIELD_MAP[quotaType];
  if (!meta || !dateKey) return;

  try {
    await DailyQuotaUsage.updateOne(
      { userId, dateKey, [meta.usageField]: { $gt: 0 } },
      { $inc: { [meta.usageField]: -1 } }
    );
  } catch {
    // Best-effort refund; never mask the original error
  }
}
