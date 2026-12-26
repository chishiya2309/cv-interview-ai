import mongoose from 'mongoose';
import { EvaluationReport } from '../../models/EvaluationReport.model.js';
import { JobWorkspace } from '../../models/JobWorkspace.model.js';

function round1(val) {
  return Math.round(val * 10) / 10;
}

/**
 * Candidate Personal Progress Dashboard (FR-C11, CF-05, EC-QTA-08)
 * Executes 3 MongoDB Aggregation Pipelines strictly scoped to authenticated userId:
 * 1. cvProgression: CV score evolution across versions (v1, v2, ...) grouped by workspace
 * 2. interviewProgression: Interview scorecard timeline (respecting CF-05 includePartial filter)
 * 3. weakTopics: Top 5 weakest technical topicTags ranked by lowest avgScore
 */
export async function getCandidateDashboardOverview({
  userId,
  workspaceId,
  includePartial = false,
}) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const workspaceObjId = workspaceId
    ? new mongoose.Types.ObjectId(workspaceId)
    : null;

  const baseCvMatch = {
    userId: userObjId,
    reportType: 'CV_ANALYSIS',
    ...(workspaceObjId ? { workspaceId: workspaceObjId } : {}),
  };

  const baseInterviewMatch = {
    userId: userObjId,
    reportType: 'INTERVIEW_SCORECARD',
    ...(workspaceObjId ? { workspaceId: workspaceObjId } : {}),
    ...(includePartial ? {} : { 'interviewScorecard.includeInDefaultAvg': true }),
  };

  // Pipeline 1: CV Progression across versions (v1, v2, ...) per Workspace
  const cvProgressionPipeline = [
    { $match: baseCvMatch },
    { $sort: { cvVersionNumber: 1, createdAt: 1 } },
    {
      $lookup: {
        from: 'job_workspaces',
        localField: 'workspaceId',
        foreignField: '_id',
        as: 'workspace',
      },
    },
    { $unwind: { path: '$workspace', preserveNullAndEmptyArrays: true } },
    {
      $group: {
        _id: '$workspaceId',
        workspaceTitle: { $first: { $ifNull: ['$workspace.title', 'Workspace đã xóa'] } },
        targetLevel: { $first: { $ifNull: ['$workspace.targetLevel', '$targetLevel'] } },
        latestCreatedAt: { $max: '$createdAt' },
        versions: {
          $push: {
            cvVersionId: { $toString: '$cvVersionId' },
            versionNumber: '$cvVersionNumber',
            totalScore: '$totalScore',
            rubricVersion: '$rubricSnapshot.rubricVersion',
            createdAt: '$createdAt',
          },
        },
      },
    },
    { $sort: { latestCreatedAt: -1 } },
    {
      $project: {
        _id: 0,
        workspaceId: { $toString: '$_id' },
        workspaceTitle: 1,
        targetLevel: 1,
        versions: 1,
      },
    },
  ];

  // Pipeline 2: Interview Score Progression over time
  const interviewProgressionPipeline = [
    { $match: baseInterviewMatch },
    { $sort: { createdAt: 1 } },
    {
      $lookup: {
        from: 'job_workspaces',
        localField: 'workspaceId',
        foreignField: '_id',
        as: 'workspace',
      },
    },
    { $unwind: { path: '$workspace', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        sessionId: { $toString: '$interviewSessionId' },
        workspaceId: { $toString: '$workspaceId' },
        workspaceTitle: { $ifNull: ['$workspace.title', 'Workspace đã xóa'] },
        targetLevel: '$targetLevel',
        totalScore: '$totalScore',
        completionRatio: { $ifNull: ['$interviewScorecard.completionRatio', 1] },
        isPartial: { $ifNull: ['$interviewScorecard.isPartial', false] },
        includeInDefaultAvg: {
          $ifNull: ['$interviewScorecard.includeInDefaultAvg', true],
        },
        createdAt: '$createdAt',
      },
    },
  ];

  // Pipeline 3: Top 5 Weakest Technical Topics (ranked by lowest average topicScore)
  const weakTopicsPipeline = [
    {
      $match: {
        ...baseInterviewMatch,
        'interviewScorecard.topicEvaluations.0': { $exists: true },
      },
    },
    { $unwind: '$interviewScorecard.topicEvaluations' },
    {
      $match: {
        'interviewScorecard.topicEvaluations.topicTag': { $type: 'string', $ne: '' },
      },
    },
    {
      $group: {
        _id: '$interviewScorecard.topicEvaluations.topicTag',
        avgScore: { $avg: '$interviewScorecard.topicEvaluations.topicScore' },
        appearances: { $sum: 1 },
        lastTestedAt: { $max: '$createdAt' },
      },
    },
    { $sort: { avgScore: 1, appearances: -1 } },
    { $limit: 5 },
    {
      $project: {
        _id: 0,
        topicTag: '$_id',
        avgScore: { $round: ['$avgScore', 1] },
        appearances: 1,
        lastTestedAt: 1,
      },
    },
  ];

  const [
    totalWorkspaces,
    totalCvAnalyzed,
    workspacesList,
    cvProgression,
    interviewProgression,
    weakTopics,
  ] = await Promise.all([
    JobWorkspace.countDocuments({ userId: userObjId }),
    EvaluationReport.countDocuments({ userId: userObjId, reportType: 'CV_ANALYSIS' }),
    JobWorkspace.find({ userId: userObjId }, { title: 1, targetLevel: 1 })
      .sort({ updatedAt: -1 })
      .lean(),
    EvaluationReport.aggregate(cvProgressionPipeline),
    EvaluationReport.aggregate(interviewProgressionPipeline),
    EvaluationReport.aggregate(weakTopicsPipeline),
  ]);

  const totalInterviewsCompleted = interviewProgression.length;
  const avgInterviewScore =
    totalInterviewsCompleted > 0
      ? round1(
          interviewProgression.reduce((acc, item) => acc + (item.totalScore || 0), 0) /
            totalInterviewsCompleted
        )
      : null;

  return {
    summary: {
      totalWorkspaces,
      totalCvAnalyzed,
      totalInterviewsCompleted,
      avgInterviewScore,
    },
    workspaces: workspacesList.map((w) => ({
      id: w._id.toString(),
      title: w.title,
      targetLevel: w.targetLevel,
    })),
    cvProgression,
    interviewProgression,
    weakTopics,
  };
}
