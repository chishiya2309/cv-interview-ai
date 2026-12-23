import { AiTelemetryLog } from '../../models/AiTelemetryLog.model.js';
import { DailyQuotaUsage } from '../../models/DailyQuotaUsage.model.js';
import { RefreshToken } from '../../models/RefreshToken.model.js';
import { SampleJd } from '../../models/SampleJd.model.js';
import { SystemConfig } from '../../models/SystemConfig.model.js';
import { User } from '../../models/User.model.js';
import { DEFAULT_SYSTEM_CONFIG } from '../../seeds/seedInitialData.js';
import { AppError } from '../../utils/AppError.js';
import { getVietnamDateKey } from '../../utils/dateKey.js';

const RANGE_MS_MAP = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

function round1(val) {
  return Math.round(val * 10) / 10;
}

function round4(val) {
  return Math.round(val * 10000) / 10000;
}

function computePercentile(sortedNums, p) {
  if (!sortedNums.length) return 0;
  const idx = Math.min(
    sortedNums.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedNums.length) - 1)
  );
  return Math.round(sortedNums[idx]);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Zero-PII AI Observability statistics over ai_telemetry_logs (FR-A03, NFR-03).
 * Never queries or exposes candidate CV content, JD text, or interview turns.
 */
export async function getObservabilityStats(range = '7d') {
  const windowMs = RANGE_MS_MAP[range] || RANGE_MS_MAP['7d'];
  const since = new Date(Date.now() - windowMs);

  const logs = await AiTelemetryLog.find(
    { createdAt: { $gte: since } },
    {
      taskType: 1,
      provider: 1,
      model: 1,
      promptTokens: 1,
      completionTokens: 1,
      estimatedCostUsd: 1,
      latencyMs: 1,
      status: 1,
      errorCode: 1,
      zodFirstPassSuccess: 1,
      retryCount: 1,
      pdfExtractionOutcome: 1,
      injectionSuspected: 1,
      createdAt: 1,
    }
  )
    .sort({ createdAt: 1 })
    .lean();

  const totalLlmCalls = logs.length;
  let successCalls = 0;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let estimatedCostUsd = 0;
  let totalLatency = 0;
  let totalRetries = 0;
  const latencies = [];

  const pdfExtractionBreakdown = { text: 0, vision: 0, rejected: 0 };
  let totalStructuredCalls = 0;
  let firstPassSuccessCount = 0;
  let retriedAndSucceededCount = 0;
  let failedAfterRetryCount = 0;
  let promptInjectionFlaggedCount = 0;

  const errorMap = new Map();
  const taskMap = new Map();
  const dailyMap = new Map();

  for (const log of logs) {
    const pTok = log.promptTokens || 0;
    const cTok = log.completionTokens || 0;
    const cost = log.estimatedCostUsd || 0;
    const lat = log.latencyMs || 0;
    const isOk = log.status === 'SUCCESS';

    if (isOk) successCalls += 1;
    totalPromptTokens += pTok;
    totalCompletionTokens += cTok;
    estimatedCostUsd += cost;
    totalLatency += lat;
    totalRetries += log.retryCount || 0;
    latencies.push(lat);

    if (log.pdfExtractionOutcome && pdfExtractionBreakdown[log.pdfExtractionOutcome] !== undefined) {
      pdfExtractionBreakdown[log.pdfExtractionOutcome] += 1;
    }

    if (log.zodFirstPassSuccess === true) {
      totalStructuredCalls += 1;
      firstPassSuccessCount += 1;
    } else if (log.zodFirstPassSuccess === false) {
      totalStructuredCalls += 1;
      if (isOk) {
        retriedAndSucceededCount += 1;
      } else {
        failedAfterRetryCount += 1;
      }
    }

    if (log.injectionSuspected) {
      promptInjectionFlaggedCount += 1;
    }

    if (!isOk) {
      const code = log.errorCode || 'AI_PROVIDER_ERROR';
      errorMap.set(code, (errorMap.get(code) || 0) + 1);
    }

    const tKey = log.taskType || 'UNKNOWN';
    if (!taskMap.has(tKey)) {
      taskMap.set(tKey, {
        taskType: tKey,
        calls: 0,
        errors: 0,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        latencySum: 0,
      });
    }
    const taskBucket = taskMap.get(tKey);
    taskBucket.calls += 1;
    if (!isOk) taskBucket.errors += 1;
    taskBucket.promptTokens += pTok;
    taskBucket.completionTokens += cTok;
    taskBucket.estimatedCostUsd += cost;
    taskBucket.latencySum += lat;

    const dateKey = getVietnamDateKey(new Date(log.createdAt));
    if (!dailyMap.has(dateKey)) {
      dailyMap.set(dateKey, {
        dateKey,
        calls: 0,
        errors: 0,
        totalTokens: 0,
        estimatedCostUsd: 0,
      });
    }
    const dayBucket = dailyMap.get(dateKey);
    dayBucket.calls += 1;
    if (!isOk) dayBucket.errors += 1;
    dayBucket.totalTokens += pTok + cTok;
    dayBucket.estimatedCostUsd += cost;
  }

  latencies.sort((a, b) => a - b);

  const errorBreakdown = [...errorMap.entries()]
    .map(([errorCode, count]) => ({ errorCode, count }))
    .sort((a, b) => b.count - a.count);

  const byTaskType = [...taskMap.values()]
    .map((b) => ({
      taskType: b.taskType,
      calls: b.calls,
      errors: b.errors,
      promptTokens: b.promptTokens,
      completionTokens: b.completionTokens,
      estimatedCostUsd: round4(b.estimatedCostUsd),
      avgLatencyMs: b.calls ? Math.round(b.latencySum / b.calls) : 0,
    }))
    .sort((a, b) => b.calls - a.calls);

  const dailyTrend = [...dailyMap.values()]
    .map((d) => ({
      ...d,
      estimatedCostUsd: round4(d.estimatedCostUsd),
    }))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  return {
    range,
    generatedAt: new Date().toISOString(),
    overview: {
      totalLlmCalls,
      successRate: totalLlmCalls ? round1((successCalls / totalLlmCalls) * 100) : 100,
      totalPromptTokens,
      totalCompletionTokens,
      estimatedCostUsd: round4(estimatedCostUsd),
      avgLatencyMs: totalLlmCalls ? Math.round(totalLatency / totalLlmCalls) : 0,
      p95LatencyMs: computePercentile(latencies, 95),
      totalRetries,
    },
    byTaskType,
    pdfExtractionBreakdown,
    zodReliability: {
      totalStructuredCalls,
      firstPassSuccessCount,
      firstPassSuccessRate: totalStructuredCalls
        ? round1((firstPassSuccessCount / totalStructuredCalls) * 100)
        : 100,
      retriedAndSucceededCount,
      failedAfterRetryCount,
    },
    errorBreakdown,
    securitySignals: {
      promptInjectionFlaggedCount,
    },
    dailyTrend,
  };
}

export async function listUsersWithTodayQuota({
  search = '',
  status = '',
  role = '',
  page = 1,
  limit = 20,
}) {
  const filter = {};
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ email: regex }, { fullName: regex }];
  }
  if (status) filter.status = status;
  if (role) filter.role = role;

  const skip = (page - 1) * limit;
  const dateKey = getVietnamDateKey();

  const [users, total] = await Promise.all([
    User.find(filter, {
      fullName: 1,
      email: 1,
      role: 1,
      status: 1,
      lockReason: 1,
      customQuotaOverride: 1,
      createdAt: 1,
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const userIds = users.map((u) => u._id);
  const usages = userIds.length
    ? await DailyQuotaUsage.find({ userId: { $in: userIds }, dateKey }).lean()
    : [];
  const usageByUserId = new Map(usages.map((u) => [u.userId.toString(), u]));

  const items = users.map((u) => {
    const id = u._id.toString();
    const today = usageByUserId.get(id);
    return {
      id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      status: u.status,
      lockReason: u.lockReason || null,
      customQuotaOverride: {
        dailyCvQuota: u.customQuotaOverride?.dailyCvQuota ?? null,
        dailyInterviewQuota: u.customQuotaOverride?.dailyInterviewQuota ?? null,
        dailyParseQuota: u.customQuotaOverride?.dailyParseQuota ?? null,
      },
      todayUsage: {
        dateKey,
        cvAnalyzeUsed: today?.cvAnalyzeUsed || 0,
        interviewUsed: today?.interviewUsed || 0,
        pdfParseUsed: today?.pdfParseUsed || 0,
      },
      createdAt: u.createdAt,
    };
  });

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function updateUserStatus({ adminId, userId, status, lockReason }) {
  if (userId === adminId) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Không thể tự khóa tài khoản quản trị viên của chính mình.'
    );
  }

  const user = await User.findByIdAndUpdate(
    userId,
    {
      status,
      lockReason: status === 'locked' ? lockReason || null : null,
    },
    { new: true }
  );

  if (!user) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy tài khoản người dùng.');
  }

  if (status === 'locked') {
    await RefreshToken.deleteMany({ userId });
  }

  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    status: user.status,
    lockReason: user.lockReason,
  };
}

export async function updateUserQuota({ userId, quotaPatch }) {
  const updateFields = {};
  if ('dailyCvQuota' in quotaPatch) {
    updateFields['customQuotaOverride.dailyCvQuota'] = quotaPatch.dailyCvQuota ?? null;
  }
  if ('dailyInterviewQuota' in quotaPatch) {
    updateFields['customQuotaOverride.dailyInterviewQuota'] =
      quotaPatch.dailyInterviewQuota ?? null;
  }
  if ('dailyParseQuota' in quotaPatch) {
    updateFields['customQuotaOverride.dailyParseQuota'] =
      quotaPatch.dailyParseQuota ?? null;
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: updateFields },
    { new: true }
  );
  if (!user) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy tài khoản người dùng.');
  }

  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    customQuotaOverride: {
      dailyCvQuota: user.customQuotaOverride?.dailyCvQuota ?? null,
      dailyInterviewQuota: user.customQuotaOverride?.dailyInterviewQuota ?? null,
      dailyParseQuota: user.customQuotaOverride?.dailyParseQuota ?? null,
    },
  };
}

export async function getGlobalConfig() {
  const config = await SystemConfig.findById('GLOBAL_CONFIG').lean();
  if (!config) {
    return {
      id: 'GLOBAL_CONFIG',
      ...DEFAULT_SYSTEM_CONFIG,
    };
  }
  return {
    id: config._id,
    rubricVersion: config.rubricVersion,
    quotas: config.quotas,
    rubrics: config.rubrics,
    updatedAt: config.updatedAt,
  };
}

export async function updateGlobalQuotas({ adminId, quotas }) {
  const updated = await SystemConfig.findByIdAndUpdate(
    'GLOBAL_CONFIG',
    { $set: { quotas, updatedBy: adminId } },
    { new: true, upsert: true }
  ).lean();

  return {
    id: updated._id,
    rubricVersion: updated.rubricVersion,
    quotas: updated.quotas,
    rubrics: updated.rubrics,
    updatedAt: updated.updatedAt,
  };
}

export async function updateGlobalRubrics({ adminId, rubrics }) {
  const updated = await SystemConfig.findByIdAndUpdate(
    'GLOBAL_CONFIG',
    {
      $set: { rubrics, updatedBy: adminId },
      $inc: { rubricVersion: 1 },
    },
    { new: true, upsert: true }
  ).lean();

  return {
    id: updated._id,
    rubricVersion: updated.rubricVersion,
    quotas: updated.quotas,
    rubrics: updated.rubrics,
    updatedAt: updated.updatedAt,
  };
}

export async function listAllSampleJds() {
  const items = await SampleJd.find({}).sort({ createdAt: -1 }).lean();
  return items.map((item) => ({
    id: item._id.toString(),
    title: item.title,
    roleCategory: item.roleCategory,
    targetLevel: item.targetLevel,
    jdText: item.jdText,
    isActive: item.isActive,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  }));
}

export async function createSampleJd({ adminId, payload }) {
  const created = await SampleJd.create({
    ...payload,
    createdBy: adminId,
  });
  return created.toJSON();
}

export async function updateSampleJd({ sampleJdId, payload }) {
  const updated = await SampleJd.findByIdAndUpdate(
    sampleJdId,
    { $set: payload },
    { new: true }
  );
  if (!updated) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy JD mẫu.');
  }
  return updated.toJSON();
}

export async function deleteSampleJd(sampleJdId) {
  const deleted = await SampleJd.findByIdAndDelete(sampleJdId);
  if (!deleted) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy JD mẫu.');
  }
}
