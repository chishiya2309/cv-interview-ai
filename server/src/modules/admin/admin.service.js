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
 * Uses a single MongoDB $facet Aggregation Pipeline (runs server-side in MongoDB
 * to stay O(1) memory on Render Free 512MB even with 100k+ telemetry logs).
 * Never queries or exposes candidate CV content, JD text, or interview turns.
 */
export async function getObservabilityStats(range = '7d') {
  const windowMs = RANGE_MS_MAP[range] || RANGE_MS_MAP['7d'];
  const since = new Date(Date.now() - windowMs);

  const [facetResult] = await AiTelemetryLog.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $facet: {
        overview: [
          { $sort: { latencyMs: 1 } },
          {
            $group: {
              _id: null,
              totalLlmCalls: { $sum: 1 },
              successCalls: {
                $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
              },
              totalPromptTokens: { $sum: { $ifNull: ['$promptTokens', 0] } },
              totalCompletionTokens: { $sum: { $ifNull: ['$completionTokens', 0] } },
              estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
              avgLatencyMs: { $avg: { $ifNull: ['$latencyMs', 0] } },
              totalRetries: { $sum: { $ifNull: ['$retryCount', 0] } },
              promptInjectionFlaggedCount: {
                $sum: { $cond: [{ $eq: ['$injectionSuspected', true] }, 1, 0] },
              },
              sortedLatencies: { $push: { $ifNull: ['$latencyMs', 0] } },
            },
          },
        ],
        byTaskType: [
          {
            $group: {
              _id: { $ifNull: ['$taskType', 'UNKNOWN'] },
              calls: { $sum: 1 },
              errors: {
                $sum: { $cond: [{ $ne: ['$status', 'SUCCESS'] }, 1, 0] },
              },
              promptTokens: { $sum: { $ifNull: ['$promptTokens', 0] } },
              completionTokens: { $sum: { $ifNull: ['$completionTokens', 0] } },
              estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
              avgLatencyMs: { $avg: { $ifNull: ['$latencyMs', 0] } },
            },
          },
          { $sort: { calls: -1 } },
          {
            $project: {
              _id: 0,
              taskType: '$_id',
              calls: 1,
              errors: 1,
              promptTokens: 1,
              completionTokens: 1,
              estimatedCostUsd: { $round: ['$estimatedCostUsd', 4] },
              avgLatencyMs: { $round: ['$avgLatencyMs', 0] },
            },
          },
        ],
        pdfExtraction: [
          { $match: { pdfExtractionOutcome: { $in: ['text', 'vision', 'rejected'] } } },
          { $group: { _id: '$pdfExtractionOutcome', count: { $sum: 1 } } },
        ],
        zodStats: [
          { $match: { zodFirstPassSuccess: { $in: [true, false] } } },
          {
            $group: {
              _id: null,
              totalStructuredCalls: { $sum: 1 },
              firstPassSuccessCount: {
                $sum: { $cond: [{ $eq: ['$zodFirstPassSuccess', true] }, 1, 0] },
              },
              retriedAndSucceededCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$zodFirstPassSuccess', false] },
                        { $eq: ['$status', 'SUCCESS'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              failedAfterRetryCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$zodFirstPassSuccess', false] },
                        { $ne: ['$status', 'SUCCESS'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        errorBreakdown: [
          { $match: { status: { $ne: 'SUCCESS' } } },
          {
            $group: {
              _id: { $ifNull: ['$errorCode', 'AI_PROVIDER_ERROR'] },
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $project: { _id: 0, errorCode: '$_id', count: 1 } },
        ],
        dailyTrend: [
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: '$createdAt',
                  timezone: 'Asia/Ho_Chi_Minh',
                },
              },
              calls: { $sum: 1 },
              errors: {
                $sum: { $cond: [{ $ne: ['$status', 'SUCCESS'] }, 1, 0] },
              },
              totalTokens: {
                $sum: {
                  $add: [
                    { $ifNull: ['$promptTokens', 0] },
                    { $ifNull: ['$completionTokens', 0] },
                  ],
                },
              },
              estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
            },
          },
          { $sort: { _id: 1 } },
          {
            $project: {
              _id: 0,
              dateKey: '$_id',
              calls: 1,
              errors: 1,
              totalTokens: 1,
              estimatedCostUsd: { $round: ['$estimatedCostUsd', 4] },
            },
          },
        ],
      },
    },
  ]);

  const ov = facetResult?.overview?.[0];
  const totalLlmCalls = ov?.totalLlmCalls || 0;
  const pdfExtractionBreakdown = { text: 0, vision: 0, rejected: 0 };
  for (const row of facetResult?.pdfExtraction || []) {
    if (row._id in pdfExtractionBreakdown) {
      pdfExtractionBreakdown[row._id] = row.count;
    }
  }

  const zod = facetResult?.zodStats?.[0];
  const totalStructuredCalls = zod?.totalStructuredCalls || 0;
  const firstPassSuccessCount = zod?.firstPassSuccessCount || 0;

  return {
    range,
    generatedAt: new Date().toISOString(),
    overview: {
      totalLlmCalls,
      successRate: totalLlmCalls
        ? round1(((ov?.successCalls || 0) / totalLlmCalls) * 100)
        : 100,
      totalPromptTokens: ov?.totalPromptTokens || 0,
      totalCompletionTokens: ov?.totalCompletionTokens || 0,
      estimatedCostUsd: round4(ov?.estimatedCostUsd || 0),
      avgLatencyMs: Math.round(ov?.avgLatencyMs || 0),
      p95LatencyMs: computePercentile(ov?.sortedLatencies || [], 95),
      totalRetries: ov?.totalRetries || 0,
    },
    byTaskType: facetResult?.byTaskType || [],
    pdfExtractionBreakdown,
    zodReliability: {
      totalStructuredCalls,
      firstPassSuccessCount,
      firstPassSuccessRate: totalStructuredCalls
        ? round1((firstPassSuccessCount / totalStructuredCalls) * 100)
        : 100,
      retriedAndSucceededCount: zod?.retriedAndSucceededCount || 0,
      failedAfterRetryCount: zod?.failedAfterRetryCount || 0,
    },
    errorBreakdown: facetResult?.errorBreakdown || [],
    securitySignals: {
      promptInjectionFlaggedCount: ov?.promptInjectionFlaggedCount || 0,
    },
    dailyTrend: facetResult?.dailyTrend || [],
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
