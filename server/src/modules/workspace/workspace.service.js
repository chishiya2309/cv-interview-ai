import mongoose from 'mongoose';
import { JobWorkspace } from '../../models/JobWorkspace.model.js';
import { CVVersion } from '../../models/CVVersion.model.js';
import { InterviewSession } from '../../models/InterviewSession.model.js';
import { EvaluationReport } from '../../models/EvaluationReport.model.js';
import { AppError } from '../../utils/AppError.js';

export const MAX_WORKSPACES_PER_USER = 20;

function formatWorkspace(ws) {
  return {
    id: ws._id.toString(),
    title: ws.title,
    targetLevel: ws.targetLevel,
    jdText: ws.jdText,
    isJdLocked: ws.isJdLocked,
    latestCvVersion: ws.latestCvVersion,
    createdAt: ws.createdAt,
    updatedAt: ws.updatedAt,
  };
}

export async function listWorkspaces(userId) {
  const workspaces = await JobWorkspace.find({ userId })
    .sort({ updatedAt: -1 })
    .lean();

  if (workspaces.length === 0) {
    return {
      items: [],
      total: 0,
      maxAllowed: MAX_WORKSPACES_PER_USER,
    };
  }

  const workspaceIds = workspaces.map((w) => w._id);
  const [latestReports, interviewCounts] = await Promise.all([
    EvaluationReport.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          workspaceId: { $in: workspaceIds },
          reportType: 'CV_ANALYSIS',
        },
      },
      { $sort: { cvVersionNumber: -1 } },
      {
        $group: {
          _id: '$workspaceId',
          latestCvScore: { $first: '$totalScore' },
        },
      },
    ]),
    InterviewSession.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          workspaceId: { $in: workspaceIds },
        },
      },
      {
        $group: {
          _id: '$workspaceId',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const scoreMap = new Map(
    latestReports.map((r) => [r._id.toString(), r.latestCvScore])
  );
  const interviewMap = new Map(
    interviewCounts.map((c) => [c._id.toString(), c.count])
  );

  return {
    items: workspaces.map((ws) => {
      const id = ws._id.toString();
      return {
        id,
        title: ws.title,
        targetLevel: ws.targetLevel,
        jdText: ws.jdText,
        isJdLocked: ws.isJdLocked,
        latestCvVersion: ws.latestCvVersion,
        latestCvScore: scoreMap.get(id) ?? null,
        interviewCount: interviewMap.get(id) ?? 0,
        createdAt: ws.createdAt,
        updatedAt: ws.updatedAt,
      };
    }),
    total: workspaces.length,
    maxAllowed: MAX_WORKSPACES_PER_USER,
  };
}

export async function createWorkspace({ userId, title, targetLevel, jdText }) {
  const count = await JobWorkspace.countDocuments({ userId });
  if (count >= MAX_WORKSPACES_PER_USER) {
    throw new AppError(
      409,
      'WORKSPACE_LIMIT_REACHED',
      `Bạn đã đạt giới hạn tối đa ${MAX_WORKSPACES_PER_USER} Job Workspace. Vui lòng xóa bớt Workspace cũ trước khi tạo mới.`
    );
  }

  const workspace = await JobWorkspace.create({
    userId,
    title,
    targetLevel,
    jdText,
    isJdLocked: false,
    latestCvVersion: 0,
  });

  return formatWorkspace(workspace);
}

export async function getWorkspaceDetail({ userId, workspaceId }) {
  const workspace = await JobWorkspace.findOne({
    _id: workspaceId,
    userId,
  }).lean();

  if (!workspace) {
    throw new AppError(
      404,
      'RESOURCE_NOT_FOUND',
      'Không tìm thấy Job Workspace.'
    );
  }

  const [cvVersions, cvReports, interviews] = await Promise.all([
    CVVersion.find({ workspaceId, userId })
      .sort({ versionNumber: -1, createdAt: -1 })
      .select('status versionNumber extractionMeta.method latestReportId createdAt')
      .lean(),
    EvaluationReport.find({
      workspaceId,
      userId,
      reportType: 'CV_ANALYSIS',
    })
      .select('cvVersionId totalScore rubricSnapshot.rubricVersion')
      .lean(),
    InterviewSession.find({ workspaceId, userId })
      .sort({ createdAt: -1 })
      .select('status targetLevel answeredTopicsCount totalTopicsCount reportId createdAt')
      .lean(),
  ]);

  const reportByCvId = new Map(
    cvReports.map((r) => [
      r.cvVersionId.toString(),
      {
        totalScore: r.totalScore,
        rubricVersion: r.rubricSnapshot?.rubricVersion ?? 1,
      },
    ])
  );

  return {
    ...formatWorkspace(workspace),
    cvVersions: cvVersions.map((cv) => {
      const id = cv._id.toString();
      const rep = reportByCvId.get(id);
      return {
        id,
        status: cv.status,
        versionNumber: cv.versionNumber,
        extractionMethod: cv.extractionMeta?.method || null,
        latestReportId: cv.latestReportId?.toString() || null,
        totalScore: rep?.totalScore ?? null,
        rubricVersion: rep?.rubricVersion ?? null,
        createdAt: cv.createdAt,
      };
    }),
    interviews: interviews.map((item) => ({
      id: item._id.toString(),
      status: item.status,
      targetLevel: item.targetLevel,
      answeredTopicsCount: item.answeredTopicsCount,
      totalTopicsCount: item.totalTopicsCount,
      reportId: item.reportId?.toString() || null,
      createdAt: item.createdAt,
    })),
  };
}

export async function updateWorkspace({
  userId,
  workspaceId,
  title,
  targetLevel,
  jdText,
}) {
  const workspace = await JobWorkspace.findOne({ _id: workspaceId, userId });
  if (!workspace) {
    throw new AppError(
      404,
      'RESOURCE_NOT_FOUND',
      'Không tìm thấy Job Workspace.'
    );
  }

  // CF-02: Lock JD and targetLevel once at least 1 CV is ANALYZED
  const attemptingJdEdit =
    (jdText !== undefined && jdText !== workspace.jdText) ||
    (targetLevel !== undefined && targetLevel !== workspace.targetLevel);

  if (workspace.isJdLocked && attemptingJdEdit) {
    throw new AppError(
      409,
      'JD_LOCKED_AFTER_ANALYSIS',
      'Workspace này đã có CV được phân tích nên không thể sửa JD hoặc Cấp độ. Hãy nhân bản sang Workspace mới để giữ sạch lịch sử so sánh.',
      { suggestedAction: 'CLONE_WORKSPACE' }
    );
  }

  if (title !== undefined) workspace.title = title;
  if (targetLevel !== undefined) workspace.targetLevel = targetLevel;
  if (jdText !== undefined) {
    workspace.jdText = jdText;
    workspace.jdSummary = null;
  }

  await workspace.save();
  return formatWorkspace(workspace);
}

export async function cloneWorkspace({
  userId,
  workspaceId,
  title,
  targetLevel,
  jdText,
}) {
  const source = await JobWorkspace.findOne({ _id: workspaceId, userId }).lean();
  if (!source) {
    throw new AppError(
      404,
      'RESOURCE_NOT_FOUND',
      'Không tìm thấy Job Workspace gốc để nhân bản.'
    );
  }

  const count = await JobWorkspace.countDocuments({ userId });
  if (count >= MAX_WORKSPACES_PER_USER) {
    throw new AppError(
      409,
      'WORKSPACE_LIMIT_REACHED',
      `Bạn đã đạt giới hạn tối đa ${MAX_WORKSPACES_PER_USER} Job Workspace. Vui lòng xóa bớt Workspace cũ trước khi nhân bản.`
    );
  }

  const clonedTitle = (title || `${source.title} (Bản sao)`).slice(0, 100);
  const cloned = await JobWorkspace.create({
    userId,
    title: clonedTitle,
    targetLevel: targetLevel || source.targetLevel,
    jdText: jdText || source.jdText,
    isJdLocked: false,
    latestCvVersion: 0,
  });

  return formatWorkspace(cloned);
}

export async function deleteWorkspace({ userId, workspaceId, force }) {
  const workspace = await JobWorkspace.findOne({
    _id: workspaceId,
    userId,
  }).lean();

  if (!workspace) {
    throw new AppError(
      404,
      'RESOURCE_NOT_FOUND',
      'Không tìm thấy Job Workspace.'
    );
  }

  // EC-INT-08: Warn if an active IN_PROGRESS interview belongs to this workspace
  if (!force) {
    const activeSession = await InterviewSession.findOne({
      workspaceId,
      userId,
      isActive: true,
    }).lean();
    if (activeSession) {
      throw new AppError(
        409,
        'ACTIVE_INTERVIEW_EXISTS',
        'Workspace này đang có 1 phiên phỏng vấn chưa hoàn tất. Xóa sẽ hủy luôn phiên này.',
        { activeSessionId: activeSession._id.toString() }
      );
    }
  }

  const runDeletes = async (session = null) => {
    const opts = session ? { session } : {};
    await EvaluationReport.deleteMany({ workspaceId, userId }, opts);
    await InterviewSession.deleteMany({ workspaceId, userId }, opts);
    await CVVersion.deleteMany({ workspaceId, userId }, opts);
    await JobWorkspace.deleteOne({ _id: workspaceId, userId }, opts);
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
}
