import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { JobWorkspace } from '../../models/JobWorkspace.model.js';
import { CVVersion } from '../../models/CVVersion.model.js';
import { EvaluationReport } from '../../models/EvaluationReport.model.js';
import { InterviewSession } from '../../models/InterviewSession.model.js';
import { SystemConfig } from '../../models/SystemConfig.model.js';
import { DEFAULT_SYSTEM_CONFIG } from '../../seeds/seedInitialData.js';
import { AppError } from '../../utils/AppError.js';
import { refundDailyQuota, reserveDailyQuota } from '../../utils/quota.service.js';
import { inspectAndExtractPdf } from '../../ai/guardrails/pdf.processor.js';
import {
  orchestrateCvGapAnalysis,
  orchestrateCvParse,
} from '../../ai/orchestrators/cv.orchestrator.js';
import { calculateDeterministicCvScore } from '../../ai/scoring/rubric.calculator.js';
import { recordAiTelemetry } from '../../ai/gateway/telemetry.logger.js';

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (EC-PDF-10)

function computeContentHash(parsedData) {
  const normalized = JSON.stringify(parsedData)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function formatCvDoc(cv) {
  return {
    id: cv._id.toString(),
    workspaceId: cv.workspaceId.toString(),
    status: cv.status,
    versionNumber: cv.versionNumber,
    extractionMeta: cv.extractionMeta,
    piiSignals: cv.piiSignals,
    parsedData: cv.parsedData,
    latestReportId: cv.latestReportId?.toString() || null,
    expiresAt: cv.expiresAt,
    createdAt: cv.createdAt,
    updatedAt: cv.updatedAt,
  };
}

function formatReportDoc(report) {
  if (!report) return null;
  return {
    id: report._id.toString(),
    reportType: report.reportType,
    targetLevel: report.targetLevel,
    cvVersionId: report.cvVersionId.toString(),
    cvVersionNumber: report.cvVersionNumber,
    rubricSnapshot: report.rubricSnapshot,
    totalScore: report.totalScore,
    cvAnalysis: report.cvAnalysis,
    createdAt: report.createdAt,
  };
}

/**
 * Step 1 (CF-01): Parse PDF or Pasted text -> DRAFT CVVersion (does NOT deduct dailyCvQuota).
 */
export async function parseAndCreateCvDraft({
  userId,
  workspaceId,
  file = null,
  pastedText = null,
}) {
  const workspace = await JobWorkspace.findOne({ _id: workspaceId, userId }).lean();
  if (!workspace) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy Job Workspace.');
  }

  // Validate PDF in-memory BEFORE reserving quota so invalid files never cost quota (EC-PDF-01..03)
  let extraction = null;
  if (file) {
    extraction = await inspectAndExtractPdf(file.buffer);
  } else {
    extraction = {
      method: 'pasted',
      pageCount: null,
      rawText: pastedText,
      visionPdfBuffer: null,
      warnings: [],
    };
  }

  // Reserve hidden anti-spam parse quota (15/day — EC-QTA-04)
  const reservedQuota = await reserveDailyQuota(userId, 'pdfParse');

  let llmOutput;
  try {
    llmOutput = await orchestrateCvParse({
      userId,
      method: extraction.method,
      rawText: extraction.rawText,
      visionPdfBuffer: extraction.visionPdfBuffer,
    });
  } catch (err) {
    await refundDailyQuota(userId, 'pdfParse', reservedQuota.dateKey);
    throw err;
  }

  // EC-PDF-07: Reject non-CV garbage documents before creating a DRAFT
  if (!llmOutput.isValidCv || !llmOutput.parsedData) {
    await recordAiTelemetry({
      userId,
      taskType: 'CV_VALIDATE',
      provider: 'orchestrator',
      model: 'validator',
      status: 'SUCCESS',
      pdfExtractionOutcome: 'rejected',
      injectionSuspected: llmOutput.injectionSuspected,
    });
    throw new AppError(
      422,
      'NOT_A_VALID_CV',
      'Tệp này có vẻ không phải là CV ứng tuyển. Bạn hãy kiểm tra lại tệp trước khi thử lại.',
      { reason: llmOutput.rejectionReason || 'Nội dung không khớp cấu trúc hồ sơ ứng tuyển.' }
    );
  }

  const contentHash = computeContentHash(llmOutput.parsedData);

  // EC-PDF-09: Detect exact duplicate against previously ANALYZED versions in same Workspace
  const existingDuplicate = await CVVersion.findOne({
    workspaceId,
    userId,
    contentHash,
    status: 'ANALYZED',
  })
    .select('_id versionNumber')
    .lean();

  const mergedWarnings = Array.from(
    new Set([...(extraction.warnings || []), ...(llmOutput.layoutWarnings || [])])
  );

  const draft = await CVVersion.create({
    workspaceId,
    userId,
    status: 'DRAFT',
    versionNumber: null,
    contentHash,
    extractionMeta: {
      method: extraction.method,
      originalFileName: file?.originalname || null,
      pageCount: extraction.pageCount,
      warnings: mergedWarnings,
    },
    piiSignals: llmOutput.piiSignals,
    parsedData: llmOutput.parsedData,
    expiresAt: new Date(Date.now() + DRAFT_TTL_MS),
  });

  return {
    cv: formatCvDoc(draft),
    duplicateWarning: existingDuplicate
      ? {
          isDuplicate: true,
          existingCvId: existingDuplicate._id.toString(),
          existingVersionNumber: existingDuplicate.versionNumber,
        }
      : {
          isDuplicate: false,
          existingCvId: null,
          existingVersionNumber: null,
        },
  };
}

export async function getCvDetail({ userId, cvId }) {
  const cv = await CVVersion.findOne({ _id: cvId, userId }).lean();
  if (!cv) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy phiên bản CV.');
  }

  const [workspace, report] = await Promise.all([
    JobWorkspace.findOne({ _id: cv.workspaceId, userId })
      .select('title targetLevel isJdLocked')
      .lean(),
    cv.latestReportId
      ? EvaluationReport.findOne({ _id: cv.latestReportId, userId }).lean()
      : null,
  ]);

  return {
    cv: formatCvDoc(cv),
    workspace: workspace
      ? {
          id: workspace._id.toString(),
          title: workspace.title,
          targetLevel: workspace.targetLevel,
          isJdLocked: workspace.isJdLocked,
        }
      : null,
    report: formatReportDoc(report),
  };
}

/**
 * Step 1.5 (FR-C04 HITL): Update DRAFT parsedData freely without consuming quota.
 */
export async function updateCvDraft({ userId, cvId, parsedData }) {
  const cv = await CVVersion.findOne({ _id: cvId, userId });
  if (!cv) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy bản nháp CV.');
  }

  if (cv.status !== 'DRAFT') {
    throw new AppError(
      409,
      'CV_ALREADY_ANALYZED',
      'Phiên bản CV này đã được chốt và phân tích nên không thể chỉnh sửa. Vui lòng tải CV mới để tạo phiên bản tiếp theo.'
    );
  }

  cv.parsedData = parsedData;
  cv.contentHash = computeContentHash(parsedData);
  await cv.save();

  return { cv: formatCvDoc(cv) };
}

/**
 * Step 2 (CF-01, FR-C05): Confirm & Analyze DRAFT -> immutable ANALYZED version + deterministic score.
 */
export async function analyzeCvDraft({ userId, cvId, parsedDataOverride = null }) {
  const cv = await CVVersion.findOne({ _id: cvId, userId });
  if (!cv) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy bản nháp CV.');
  }

  if (cv.status !== 'DRAFT') {
    throw new AppError(
      409,
      'CV_ALREADY_ANALYZED',
      'Phiên bản CV này đã được phân tích trước đó.'
    );
  }

  const workspace = await JobWorkspace.findOne({
    _id: cv.workspaceId,
    userId,
  }).lean();
  if (!workspace) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy Job Workspace.');
  }

  const finalParsedData = parsedDataOverride || cv.parsedData;

  // Phase 1: Atomic Reserve dailyCvQuota (5/day GMT+7 — EC-QTA-01)
  const reservedQuota = await reserveDailyQuota(userId, 'cvAnalyze');

  try {
    const config = await SystemConfig.findById('GLOBAL_CONFIG').lean();
    const rubricVersion =
      config?.rubricVersion ?? DEFAULT_SYSTEM_CONFIG.rubricVersion;
    const appliedWeights =
      config?.rubrics?.[workspace.targetLevel]?.cvWeights ??
      DEFAULT_SYSTEM_CONFIG.rubrics[workspace.targetLevel].cvWeights;

    const { analysis } = await orchestrateCvGapAnalysis({
      userId,
      targetLevel: workspace.targetLevel,
      parsedData: finalParsedData,
      piiSignals: cv.piiSignals,
      jdText: workspace.jdText,
    });

    // Deterministic backend score computation (RUBRIC_CONFIG.md §2.C)
    const totalScore = calculateDeterministicCvScore(
      analysis.criteriaScores,
      appliedWeights
    );

    // Atomically assign next versionNumber & lock JD (CF-02, DB_SCHEMA.md §2.3)
    const updatedWorkspace = await JobWorkspace.findOneAndUpdate(
      { _id: workspace._id, userId },
      {
        $inc: { latestCvVersion: 1 },
        $set: {
          isJdLocked: true,
          ...(workspace.jdSummary ? {} : { jdSummary: analysis.jdSummary }),
        },
      },
      { new: true }
    ).lean();

    const versionNumber = updatedWorkspace.latestCvVersion;

    const report = await EvaluationReport.create({
      userId,
      workspaceId: workspace._id,
      reportType: 'CV_ANALYSIS',
      targetLevel: workspace.targetLevel,
      cvVersionId: cv._id,
      cvVersionNumber: versionNumber,
      interviewSessionId: null,
      rubricSnapshot: {
        rubricVersion,
        appliedWeights,
      },
      totalScore,
      cvAnalysis: {
        criteriaScores: analysis.criteriaScores,
        matchedSkills: analysis.matchedSkills,
        missingSkills: analysis.missingSkills,
        rewriteSuggestions: analysis.rewriteSuggestions,
      },
      interviewScorecard: null,
    });

    // Lock CV as immutable ANALYZED and clear TTL expiresAt
    cv.parsedData = finalParsedData;
    cv.contentHash = computeContentHash(finalParsedData);
    cv.status = 'ANALYZED';
    cv.versionNumber = versionNumber;
    cv.cvSummary = analysis.cvSummary;
    cv.latestReportId = report._id;
    cv.expiresAt = null;
    await cv.save();

    return {
      cv: formatCvDoc(cv),
      report: formatReportDoc(report),
      remainingQuota: {
        used: reservedQuota.used,
        limit: reservedQuota.limit,
        remaining: reservedQuota.remaining,
      },
    };
  } catch (err) {
    // Phase 3: Atomic Refund on any LLM/Zod/system error (EC-QTA-02)
    await refundDailyQuota(userId, 'cvAnalyze', reservedQuota.dateKey);
    throw err;
  }
}

/**
 * FR-C06 & CF-04: Side-by-side comparison of 2 ANALYZED CV versions in same Workspace.
 */
export async function compareWorkspaceCvs({
  userId,
  workspaceId,
  baseId,
  targetId,
}) {
  if (!baseId || !targetId || baseId === targetId) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Vui lòng chọn 2 phiên bản CV khác nhau để so sánh.'
    );
  }

  const reports = await EvaluationReport.find({
    userId,
    workspaceId,
    reportType: 'CV_ANALYSIS',
    cvVersionId: {
      $in: [
        new mongoose.Types.ObjectId(baseId),
        new mongoose.Types.ObjectId(targetId),
      ],
    },
  }).lean();

  const baseReport = reports.find((r) => r.cvVersionId.toString() === baseId);
  const targetReport = reports.find((r) => r.cvVersionId.toString() === targetId);

  if (!baseReport || !targetReport) {
    throw new AppError(
      404,
      'RESOURCE_NOT_FOUND',
      'Không tìm thấy đầy đủ báo cáo phân tích cho 2 phiên bản CV đã chọn trong Workspace này.'
    );
  }

  const baseRubricV = baseReport.rubricSnapshot.rubricVersion;
  const targetRubricV = targetReport.rubricSnapshot.rubricVersion;
  const rubricVersionMismatch = baseRubricV !== targetRubricV;

  const baseScoreMap = new Map(
    baseReport.cvAnalysis.criteriaScores.map((c) => [c.code, c.score])
  );
  const targetScoreMap = new Map(
    targetReport.cvAnalysis.criteriaScores.map((c) => [c.code, c.score])
  );

  const criteriaDiff = ['C1', 'C2', 'C3', 'C4', 'C5'].map((code) => {
    const baseScore = baseScoreMap.get(code) ?? 0;
    const targetScore = targetScoreMap.get(code) ?? 0;
    return {
      code,
      baseScore,
      targetScore,
      delta: targetScore - baseScore,
    };
  });

  const baseMissingReq = baseReport.cvAnalysis.missingSkills?.required || [];
  const targetMissingReq = targetReport.cvAnalysis.missingSkills?.required || [];
  const targetMissingSet = new Set(targetMissingReq.map((s) => s.toLowerCase()));

  const baseMatchedSet = new Set(
    (baseReport.cvAnalysis.matchedSkills || []).map((s) => s.toLowerCase())
  );
  const targetMatched = targetReport.cvAnalysis.matchedSkills || [];

  return {
    rubricVersionMismatch,
    rubricWarning: rubricVersionMismatch
      ? `Trọng số tiêu chí đã cập nhật giữa hai phiên bản (Rubric v${baseRubricV} → v${targetRubricV}). Vui lòng đối chiếu thêm điểm gốc thang 0–5 của từng tiêu chí.`
      : null,
    base: {
      cvId: baseReport.cvVersionId.toString(),
      versionNumber: baseReport.cvVersionNumber,
      totalScore: baseReport.totalScore,
      rubricVersion: baseRubricV,
      analyzedAt: baseReport.createdAt,
    },
    target: {
      cvId: targetReport.cvVersionId.toString(),
      versionNumber: targetReport.cvVersionNumber,
      totalScore: targetReport.totalScore,
      rubricVersion: targetRubricV,
      analyzedAt: targetReport.createdAt,
    },
    totalScoreDelta:
      Math.round((targetReport.totalScore - baseReport.totalScore) * 10) / 10,
    criteriaDiff,
    skillsDiff: {
      resolvedMissingRequired: baseMissingReq.filter(
        (s) => !targetMissingSet.has(s.toLowerCase())
      ),
      remainingMissingRequired: targetMissingReq,
      newlyMatchedSkills: targetMatched.filter(
        (s) => !baseMatchedSet.has(s.toLowerCase())
      ),
    },
  };
}

export async function deleteCvVersion({ userId, cvId, force = false }) {
  const cv = await CVVersion.findOne({ _id: cvId, userId }).lean();
  if (!cv) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy phiên bản CV.');
  }

  if (!force) {
    const activeSession = await InterviewSession.findOne({
      cvVersionId: cvId,
      userId,
      isActive: true,
    }).lean();
    if (activeSession) {
      throw new AppError(
        409,
        'ACTIVE_INTERVIEW_EXISTS',
        'Phiên bản CV này đang gắn với 1 phiên phỏng vấn chưa hoàn tất. Xóa sẽ hủy luôn phiên này.',
        { activeSessionId: activeSession._id.toString() }
      );
    }
  }

  await EvaluationReport.deleteMany({ cvVersionId: cvId, userId });
  await InterviewSession.deleteMany({ cvVersionId: cvId, userId });
  await CVVersion.deleteOne({ _id: cvId, userId });
}
