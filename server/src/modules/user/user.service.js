import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../../models/User.model.js';
import { RefreshToken } from '../../models/RefreshToken.model.js';
import { SystemConfig } from '../../models/SystemConfig.model.js';
import { DailyQuotaUsage } from '../../models/DailyQuotaUsage.model.js';
import { JobWorkspace } from '../../models/JobWorkspace.model.js';
import { CVVersion } from '../../models/CVVersion.model.js';
import { InterviewSession } from '../../models/InterviewSession.model.js';
import { EvaluationReport } from '../../models/EvaluationReport.model.js';
import { AiTelemetryLog } from '../../models/AiTelemetryLog.model.js';
import { AppError } from '../../utils/AppError.js';
import {
  countUserStorageArtifacts,
  purgeUserStorageArtifacts,
} from '../../utils/storageCleanup.service.js';
import { getVietnamDateKey, getVietnamNextResetIso } from '../../utils/dateKey.js';
import { DEFAULT_SYSTEM_CONFIG } from '../../seeds/seedInitialData.js';

export async function getCurrentUserProfile(userId) {
  const user = await User.findById(userId).lean();
  if (!user) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy tài khoản.');
  }

  const dateKey = getVietnamDateKey();
  const [config, usage, activeSession] = await Promise.all([
    SystemConfig.findById('GLOBAL_CONFIG').lean(),
    DailyQuotaUsage.findOne({ userId, dateKey }).lean(),
    InterviewSession.findOne({ userId, isActive: true })
      .populate('workspaceId', 'title')
      .lean(),
  ]);

  const defaultQuotas = config?.quotas || DEFAULT_SYSTEM_CONFIG.quotas;
  const override = user.customQuotaOverride || {};

  const cvLimit = override.dailyCvQuota ?? defaultQuotas.defaultDailyCvQuota;
  const interviewLimit =
    override.dailyInterviewQuota ?? defaultQuotas.defaultDailyInterviewQuota;
  const parseLimit =
    override.dailyParseQuota ?? defaultQuotas.defaultDailyParseQuota;

  const cvUsed = usage?.cvAnalyzeUsed || 0;
  const interviewUsed = usage?.interviewUsed || 0;
  const parseUsed = usage?.pdfParseUsed || 0;

  return {
    user: {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
    },
    quota: {
      dateKey,
      resetsAt: getVietnamNextResetIso(),
      cvAnalyze: {
        used: cvUsed,
        limit: cvLimit,
        remaining: Math.max(0, cvLimit - cvUsed),
      },
      interview: {
        used: interviewUsed,
        limit: interviewLimit,
        remaining: Math.max(0, interviewLimit - interviewUsed),
      },
      pdfParse: {
        used: parseUsed,
        limit: parseLimit,
        remaining: Math.max(0, parseLimit - parseUsed),
      },
    },
    activeInterview: activeSession
      ? {
          sessionId: activeSession._id.toString(),
          workspaceId:
            activeSession.workspaceId?._id?.toString() ||
            activeSession.workspaceId?.toString(),
          workspaceTitle: activeSession.workspaceId?.title || '',
          status: activeSession.status,
          currentTurnIndex: activeSession.currentTurnIndex,
          lastActivityAt: activeSession.lastActivityAt,
        }
      : null,
  };
}

export async function changeCurrentUserPassword({
  userId,
  currentPassword,
  newPassword,
}) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy tài khoản.');
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Mật khẩu hiện tại không chính xác.'
    );
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();

  // Revoke all existing refresh tokens on every device (FR-C02)
  await RefreshToken.deleteMany({ userId });

  return {
    message:
      'Đổi mật khẩu thành công. Các phiên đăng nhập trên thiết bị khác đã được đăng xuất.',
  };
}

export async function getUserDataSummary(userId) {
  const [
    workspacesCount,
    cvVersionsCount,
    interviewSessionsCount,
    evaluationReportsCount,
    storedFilesOnDisk,
  ] = await Promise.all([
    JobWorkspace.countDocuments({ userId }),
    CVVersion.countDocuments({ userId }),
    InterviewSession.countDocuments({ userId }),
    EvaluationReport.countDocuments({ userId }),
    countUserStorageArtifacts(userId),
  ]);

  return {
    workspacesCount,
    cvVersionsCount,
    interviewSessionsCount,
    evaluationReportsCount,
    storedFilesOnDisk,
    pdfStorageMode: 'RAM_ONLY',
  };
}

export async function purgeCurrentUserPrivacyData({ userId, password, force }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy tài khoản.');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Mật khẩu xác nhận không chính xác.'
    );
  }

  if (!force) {
    const activeSession = await InterviewSession.findOne({
      userId,
      isActive: true,
    }).lean();
    if (activeSession) {
      throw new AppError(
        409,
        'ACTIVE_INTERVIEW_EXISTS',
        'Bạn đang có 1 phiên phỏng vấn chưa hoàn tất. Xóa toàn bộ dữ liệu riêng tư sẽ hủy luôn phiên này.',
        { activeSessionId: activeSession._id.toString() }
      );
    }
  }

  const deletedCounts = {
    evaluationReports: 0,
    interviewSessions: 0,
    cvVersions: 0,
    workspaces: 0,
    filesDeleted: 0,
  };

  const runDeletes = async (session = null) => {
    const opts = session ? { session } : {};
    deletedCounts.evaluationReports = (
      await EvaluationReport.deleteMany({ userId }, opts)
    ).deletedCount;
    deletedCounts.interviewSessions = (
      await InterviewSession.deleteMany({ userId }, opts)
    ).deletedCount;
    deletedCounts.cvVersions = (await CVVersion.deleteMany({ userId }, opts)).deletedCount;
    deletedCounts.workspaces = (
      await JobWorkspace.deleteMany({ userId }, opts)
    ).deletedCount;
  };

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await runDeletes(session);
    });
  } catch (err) {
    if (
      err?.codeName === 'IllegalOperation' ||
      err?.message?.includes('Transaction numbers are only allowed')
    ) {
      await runDeletes(null);
    } else {
      throw err;
    }
  } finally {
    await session.endSession();
  }

  const storageResult = await purgeUserStorageArtifacts(userId);
  deletedCounts.filesDeleted = storageResult.filesDeleted;

  return {
    message:
      'Đã xóa vĩnh viễn toàn bộ dữ liệu CV, Không gian ứng tuyển, Phỏng vấn và Báo cáo. Tài khoản đăng nhập của bạn vẫn được giữ nguyên.',
    deletedCounts,
  };
}

export async function deleteCurrentUserAccount({ userId, password, force }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy tài khoản.');
  }

  if (user.role === 'admin') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Không thể tự xóa tài khoản quản trị viên.'
    );
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Mật khẩu xác nhận không chính xác.'
    );
  }

  if (!force) {
    const activeSession = await InterviewSession.findOne({
      userId,
      isActive: true,
    }).lean();
    if (activeSession) {
      throw new AppError(
        409,
        'ACTIVE_INTERVIEW_EXISTS',
        'Bạn đang có 1 phiên phỏng vấn chưa hoàn tất. Xóa tài khoản sẽ hủy luôn phiên này.',
        { activeSessionId: activeSession._id.toString() }
      );
    }
  }

  const runDeletes = async (session = null) => {
    const opts = session ? { session } : {};
    await EvaluationReport.deleteMany({ userId }, opts);
    await InterviewSession.deleteMany({ userId }, opts);
    await CVVersion.deleteMany({ userId }, opts);
    await JobWorkspace.deleteMany({ userId }, opts);
    await RefreshToken.deleteMany({ userId }, opts);
    await DailyQuotaUsage.deleteMany({ userId }, opts);
    // Anonymize telemetry logs (Right to be Forgotten while preserving aggregate technical metrics)
    await AiTelemetryLog.updateMany({ userId }, { $set: { userId: null } }, opts);
    await User.deleteOne({ _id: userId }, opts);
  };

  // Use multi-document transaction on Atlas Replica Set; fallback cleanly if standalone MongoDB in test
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await runDeletes(session);
    });
  } catch (err) {
    if (
      err?.codeName === 'IllegalOperation' ||
      err?.message?.includes('Transaction numbers are only allowed')
    ) {
      await runDeletes(null);
    } else {
      throw err;
    }
  } finally {
    await session.endSession();
  }

  await purgeUserStorageArtifacts(userId);
}
