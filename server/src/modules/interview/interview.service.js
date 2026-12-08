import mongoose from 'mongoose';
import { CVVersion } from '../../models/CVVersion.model.js';
import { EvaluationReport } from '../../models/EvaluationReport.model.js';
import { InterviewSession } from '../../models/InterviewSession.model.js';
import { JobWorkspace } from '../../models/JobWorkspace.model.js';
import { SystemConfig } from '../../models/SystemConfig.model.js';
import { DEFAULT_SYSTEM_CONFIG } from '../../seeds/seedInitialData.js';
import { AppError } from '../../utils/AppError.js';
import {
  refundDailyQuota,
  reserveDailyQuota,
} from '../../utils/quota.service.js';
import {
  calculateInterviewScorecard,
  computeAllowedActions,
  MAX_FOLLOW_UPS_PER_TOPIC,
  MAX_HINTS_PER_TOPIC,
  MAX_SESSION_TURNS,
  MIN_TOPICS_FOR_SCORECARD,
  resolveNextAction,
} from '../../ai/scoring/interview.calculator.js';
import {
  orchestrateInterviewInit,
  orchestrateInterviewScorecard,
  orchestrateInterviewTurn,
} from '../../ai/orchestrators/interview.orchestrator.js';

const LEASE_TIMEOUT_MS = 90 * 1000;
const SESSION_EXPIRE_MS = 24 * 60 * 60 * 1000;

function assertObjectId(id, label = 'ID') {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', `Không tìm thấy ${label}.`);
  }
}

function getAnsweredTopicIndices(turns = []) {
  const set = new Set();
  for (const t of turns) {
    if (!t.isSkipped && typeof t.answerText === 'string' && t.answerText.trim().length > 0) {
      set.add(t.topicIndex);
    }
  }
  return [...set].sort((a, b) => a - b);
}

function formatSessionDto(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const currentTopic = obj.interviewPlan?.[obj.currentTopicIndex];
  return {
    id: obj._id.toString(),
    workspaceId: obj.workspaceId?._id
      ? obj.workspaceId._id.toString()
      : obj.workspaceId.toString(),
    workspaceTitle: obj.workspaceId?.title || undefined,
    cvVersionId: obj.cvVersionId.toString(),
    targetLevel: obj.targetLevel,
    status: obj.status,
    isActive: obj.isActive,
    currentTurnIndex: obj.currentTurnIndex,
    currentTopicIndex: obj.currentTopicIndex,
    answeredTopicsCount: obj.answeredTopicsCount,
    totalTopicsCount: obj.totalTopicsCount,
    maxTurns: MAX_SESSION_TURNS,
    contextSnapshot: obj.contextSnapshot || null,
    interviewPlan: obj.interviewPlan || [],
    rollingSummary: obj.rollingSummary || '',
    turns: obj.turns || [],
    topicControls: currentTopic
      ? {
          canRequestHint: (currentTopic.hintCount || 0) < MAX_HINTS_PER_TOPIC,
          remainingFollowUps: Math.max(
            0,
            MAX_FOLLOW_UPS_PER_TOPIC - (currentTopic.followUpCount || 0)
          ),
        }
      : { canRequestHint: false, remainingFollowUps: 0 },
    reportId: obj.reportId ? obj.reportId.toString() : null,
    lastActivityAt: obj.lastActivityAt,
    createdAt: obj.createdAt,
  };
}

async function expireIfStale(session) {
  if (!session || !session.isActive) return session;
  const elapsed = Date.now() - new Date(session.lastActivityAt || session.createdAt).getTime();
  if (elapsed > SESSION_EXPIRE_MS) {
    session.status = 'EXPIRED';
    session.isActive = false;
    session.lockedAt = null;
    await session.save();
  }
  return session;
}

async function unlockIfLeaseExpired(session) {
  if (
    session &&
    session.status === 'PROCESSING_TURN' &&
    session.lockedAt &&
    Date.now() - new Date(session.lockedAt).getTime() > LEASE_TIMEOUT_MS
  ) {
    session.status = 'IN_PROGRESS';
    session.lockedAt = null;
    await session.save();
  }
  return session;
}

async function scoreAndCompleteSession({ session, userId, answeredTopicIndices }) {
  const config = await SystemConfig.findById('GLOBAL_CONFIG').lean();
  const rubricVersion = config?.rubricVersion ?? DEFAULT_SYSTEM_CONFIG.rubricVersion;
  const levelRubric =
    config?.rubrics?.[session.targetLevel] ||
    DEFAULT_SYSTEM_CONFIG.rubrics[session.targetLevel];
  const interviewWeights = levelRubric.interviewWeights;

  const llmScorecard = await orchestrateInterviewScorecard({
    userId,
    targetLevel: session.targetLevel,
    contextSnapshot: session.contextSnapshot,
    interviewPlan: session.interviewPlan,
    turns: session.turns,
    answeredTopicIndices,
  });

  const { totalScore, interviewScorecard } = calculateInterviewScorecard({
    llmScorecard,
    interviewPlan: session.interviewPlan,
    answeredTopicIndices,
    interviewWeights,
  });

  const report = await EvaluationReport.create({
    userId,
    workspaceId: session.workspaceId,
    reportType: 'INTERVIEW_SCORECARD',
    targetLevel: session.targetLevel,
    cvVersionId: session.cvVersionId,
    cvVersionNumber: session.contextSnapshot?.cvVersionNumber || 1,
    interviewSessionId: session._id,
    rubricSnapshot: {
      rubricVersion,
      appliedWeights: interviewWeights,
    },
    totalScore,
    interviewScorecard,
  });

  session.status = 'COMPLETED';
  session.isActive = false;
  session.lockedAt = null;
  session.answeredTopicsCount = answeredTopicIndices.length;
  session.reportId = report._id;
  session.lastActivityAt = new Date();
  await session.save();

  return { report, interviewScorecard, totalScore };
}

export async function getActiveInterview(userId) {
  const active = await InterviewSession.findOne({ userId, isActive: true }).populate(
    'workspaceId',
    'title'
  );

  if (active) {
    await expireIfStale(active);
    if (active.isActive) {
      await unlockIfLeaseExpired(active);
      return {
        activeSession: formatSessionDto(active),
        expiredSession: null,
      };
    }
    return {
      activeSession: null,
      expiredSession: formatSessionDto(active),
    };
  }

  const latestExpired = await InterviewSession.findOne({
    userId,
    status: 'EXPIRED',
    reportId: null,
  })
    .sort({ updatedAt: -1 })
    .populate('workspaceId', 'title');

  return {
    activeSession: null,
    expiredSession: latestExpired ? formatSessionDto(latestExpired) : null,
  };
}

export async function startInterview({ userId, cvVersionId }) {
  assertObjectId(cvVersionId, 'phiên bản CV');

  const cv = await CVVersion.findOne({ _id: cvVersionId, userId }).lean();
  if (!cv) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy phiên bản CV.');
  }
  if (cv.status !== 'ANALYZED') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'CV cần được hoàn tất phân tích CV–JD trước khi bắt đầu phỏng vấn.'
    );
  }

  const workspace = await JobWorkspace.findOne({
    _id: cv.workspaceId,
    userId,
  }).lean();
  if (!workspace) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy Job Workspace.');
  }

  // Auto-expire any stale >24h active session first
  const existingActive = await InterviewSession.findOne({ userId, isActive: true });
  if (existingActive) {
    await expireIfStale(existingActive);
    if (existingActive.isActive) {
      throw new AppError(
        409,
        'ACTIVE_INTERVIEW_EXISTS',
        'Bạn đang có một phiên phỏng vấn chưa hoàn tất. Vui lòng tiếp tục hoặc kết thúc phiên hiện tại trước.',
        { activeSessionId: existingActive._id.toString() }
      );
    }
  }

  const cvReport = cv.reportId
    ? await EvaluationReport.findById(cv.reportId).lean()
    : null;
  const missingRequiredSkills = cvReport?.cvAnalysis?.missingSkills?.required || [];

  // Atomic 2-step quota reserve (3/day)
  const quotaReservation = await reserveDailyQuota(userId, 'interview');

  let session;
  try {
    session = await InterviewSession.create({
      workspaceId: workspace._id,
      cvVersionId: cv._id,
      userId,
      targetLevel: workspace.targetLevel,
      status: 'CREATED',
      isActive: true,
      currentTurnIndex: 0,
      currentTopicIndex: 0,
      answeredTopicsCount: 0,
      totalTopicsCount: 5,
      contextSnapshot: {
        cvVersionNumber: cv.versionNumber,
        cvSummary:
          cvReport?.cvAnalysis?.cvSummary ||
          cv.parsedData?.summary ||
          `Ứng viên vị trí ${workspace.title}`,
        jdSummary:
          cvReport?.cvAnalysis?.jdSummary || workspace.jdText.slice(0, 400),
      },
      lastActivityAt: new Date(),
    });
  } catch (err) {
    await refundDailyQuota(userId, 'interview', quotaReservation.dateKey);
    if (err?.code === 11000) {
      throw new AppError(
        409,
        'ACTIVE_INTERVIEW_EXISTS',
        'Bạn đang có một phiên phỏng vấn chưa hoàn tất.'
      );
    }
    throw err;
  }

  try {
    const { interviewPlan, openingQuestion } = await orchestrateInterviewInit({
      userId,
      targetLevel: workspace.targetLevel,
      parsedData: cv.parsedData,
      jdText: workspace.jdText,
      missingRequiredSkills,
    });

    const now = new Date();
    session.status = 'IN_PROGRESS';
    session.interviewPlan = interviewPlan.map((topic, idx) => ({
      ...topic,
      followUpCount: 0,
      hintCount: 0,
      status: idx === 0 ? 'ACTIVE' : 'PENDING',
    }));
    session.totalTopicsCount = interviewPlan.length;
    session.turns = [
      {
        turnIndex: 0,
        topicIndex: 0,
        turnType: 'MAIN',
        questionText: openingQuestion,
        answerText: null,
        inputMode: null,
        isSkipped: false,
        briefFeedback: null,
        idempotencyKey: null,
        hints: [],
        askedAt: now,
        answeredAt: null,
      },
    ];
    session.lastActivityAt = now;
    await session.save();

    return {
      session: formatSessionDto(session),
      remainingQuota: {
        used: quotaReservation.used,
        limit: quotaReservation.limit,
        remaining: quotaReservation.remaining,
      },
    };
  } catch (err) {
    await InterviewSession.deleteOne({ _id: session._id });
    await refundDailyQuota(userId, 'interview', quotaReservation.dateKey);
    throw err;
  }
}

export async function getInterviewSession({ userId, sessionId }) {
  assertObjectId(sessionId, 'phiên phỏng vấn');

  const session = await InterviewSession.findOne({ _id: sessionId, userId }).populate(
    'workspaceId',
    'title'
  );
  if (!session) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy phiên phỏng vấn.');
  }

  await expireIfStale(session);
  await unlockIfLeaseExpired(session);

  return formatSessionDto(session);
}

export async function submitInterviewTurn({
  userId,
  sessionId,
  idempotencyKey,
  expectedTurnIndex,
  action,
  answerText,
  inputMode = 'text',
}) {
  assertObjectId(sessionId, 'phiên phỏng vấn');

  // 1. Check ownership + Idempotency-Key deduplication BEFORE acquiring lock (EC-INT-02)
  const existing = await InterviewSession.findOne({ _id: sessionId, userId });
  if (!existing) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy phiên phỏng vấn.');
  }

  const matchedTurn = (existing.turns || []).find(
    (t) => t.idempotencyKey === idempotencyKey
  );
  if (matchedTurn) {
    const nextTurn = existing.turns[matchedTurn.turnIndex + 1] || null;
    const topic = existing.interviewPlan[existing.currentTopicIndex];
    return {
      sessionStatus: existing.status,
      currentTurnIndex: existing.currentTurnIndex,
      currentTopicIndex: existing.currentTopicIndex,
      answeredTopicsCount: existing.answeredTopicsCount,
      nextAction:
        existing.status === 'COMPLETED' || existing.status === 'ABANDONED'
          ? 'COMPLETE'
          : nextTurn?.turnType === 'FOLLOW_UP'
            ? 'FOLLOW_UP'
            : 'NEXT_TOPIC',
      previousTurn: {
        turnIndex: matchedTurn.turnIndex,
        answerText: matchedTurn.answerText,
        briefFeedback: matchedTurn.briefFeedback,
      },
      nextTurn,
      topicControls: topic
        ? {
            canRequestHint: (topic.hintCount || 0) < MAX_HINTS_PER_TOPIC,
            remainingFollowUps: Math.max(
              0,
              MAX_FOLLOW_UPS_PER_TOPIC - (topic.followUpCount || 0)
            ),
          }
        : { canRequestHint: false, remainingFollowUps: 0 },
      reportId: existing.reportId ? existing.reportId.toString() : null,
      idempotentReplay: true,
    };
  }

  // Check hint idempotency replay
  for (const turn of existing.turns || []) {
    const matchedHint = (turn.hints || []).find(
      (h) => h.idempotencyKey === idempotencyKey
    );
    if (matchedHint) {
      const topic = existing.interviewPlan[existing.currentTopicIndex];
      return {
        sessionStatus: existing.status,
        currentTurnIndex: existing.currentTurnIndex,
        currentTopicIndex: existing.currentTopicIndex,
        answeredTopicsCount: existing.answeredTopicsCount,
        nextAction: 'HINT',
        hintText: matchedHint.text,
        previousTurn: {
          turnIndex: turn.turnIndex,
          answerText: null,
          briefFeedback: matchedHint.briefFeedback || null,
        },
        nextTurn: null,
        topicControls: {
          canRequestHint: (topic?.hintCount || 0) < MAX_HINTS_PER_TOPIC,
          remainingFollowUps: Math.max(
            0,
            MAX_FOLLOW_UPS_PER_TOPIC - (topic?.followUpCount || 0)
          ),
        },
        reportId: null,
        idempotentReplay: true,
      };
    }
  }

  await expireIfStale(existing);
  if (!existing.isActive) {
    throw new AppError(
      409,
      'SESSION_NOT_ACTIVE',
      'Phiên phỏng vấn này đã kết thúc hoặc hết hạn.'
    );
  }

  // 2. Atomic Turn Lock + Optimistic Concurrency + 90s Lease Timeout (EC-INT-03..05)
  const now = new Date();
  const leaseCutoff = new Date(now.getTime() - LEASE_TIMEOUT_MS);

  const locked = await InterviewSession.findOneAndUpdate(
    {
      _id: sessionId,
      userId,
      currentTurnIndex: expectedTurnIndex,
      $or: [
        { status: 'IN_PROGRESS' },
        { status: 'PROCESSING_TURN', lockedAt: { $lt: leaseCutoff } },
      ],
    },
    {
      $set: {
        status: 'PROCESSING_TURN',
        lockedAt: now,
      },
    },
    { new: true }
  );

  if (!locked) {
    const latest = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!latest || !latest.isActive) {
      throw new AppError(
        409,
        'SESSION_NOT_ACTIVE',
        'Phiên phỏng vấn này không còn hoạt động.'
      );
    }
    if (latest.status === 'PROCESSING_TURN' || latest.status === 'SCORING') {
      throw new AppError(
        409,
        'TURN_IN_PROGRESS',
        'AI đang xử lý lượt trả lời trước đó. Vui lòng đợi giây lát.'
      );
    }
    throw new AppError(
      409,
      'STALE_SESSION_STATE',
      'Trạng thái phiên phỏng vấn đã thay đổi ở tab khác. Đang đồng bộ lại...',
      { latestSession: formatSessionDto(latest) }
    );
  }

  // 3. Process turn inside try/catch with guaranteed rollback on error (EC-INT-06)
  try {
    const currentTopicIndex = locked.currentTopicIndex;
    const currentTopic = locked.interviewPlan[currentTopicIndex];
    const currentTurn = locked.turns[expectedTurnIndex];

    if (!currentTopic || !currentTurn) {
      throw new AppError(
        409,
        'STALE_SESSION_STATE',
        'Dữ liệu lượt phỏng vấn không đồng bộ.',
        { latestSession: formatSessionDto(locked) }
      );
    }

    if (action === 'HINT' && (currentTopic.hintCount || 0) >= MAX_HINTS_PER_TOPIC) {
      throw new AppError(
        409,
        'HINT_LIMIT_REACHED',
        'Bạn đã dùng hết 1 lượt gợi ý cho chủ đề này. Hãy thử trả lời theo ý hiểu hoặc chọn Bỏ qua.'
      );
    }

    const allowedActions = computeAllowedActions({
      candidateAction: action,
      currentTopicIndex,
      totalTopicsCount: locked.totalTopicsCount || locked.interviewPlan.length,
      followUpCount: currentTopic.followUpCount || 0,
      hintCount: currentTopic.hintCount || 0,
      totalTurnsCount: locked.turns.length,
    });

    // Rolling Summary cadence: compress after every 2 turns (FR-C09)
    const completedBeforeThis = locked.turns.filter(
      (t) => t.answeredAt !== null && t.answeredAt !== undefined
    ).length;
    const completedAfterThis =
      action === 'HINT' ? completedBeforeThis : completedBeforeThis + 1;
    const shouldUpdateSummary =
      completedAfterThis >= 2 && completedAfterThis % 2 === 0;

    // Only pass the last 2 completed raw turns + rollingSummary to keep tokens bounded
    const recentTurns = locked.turns
      .filter((t) => t.turnIndex < expectedTurnIndex)
      .slice(-2);

    const llmResult = await orchestrateInterviewTurn({
      userId,
      targetLevel: locked.targetLevel,
      contextSnapshot: locked.contextSnapshot,
      interviewPlan: locked.interviewPlan,
      currentTopicIndex,
      rollingSummary: locked.rollingSummary || '',
      recentTurns,
      currentQuestion: currentTurn.questionText,
      candidateAction: action,
      answerText: action === 'ANSWER' ? answerText : '',
      inputMode,
      allowedActions,
      shouldUpdateSummary,
    });

    const finalAction = resolveNextAction(
      llmResult.recommendedNextAction,
      allowedActions
    );

    const finishedAt = new Date();

    // Case A: HINT — nudge candidate without advancing turnIndex
    if (finalAction === 'HINT') {
      const hintText =
        llmResult.nextMessageText ||
        'Hãy thử phân tích vấn đề theo 2 ý: mục tiêu cần giải quyết và cơ chế kỹ thuật bạn đã áp dụng trong dự án.';

      locked.interviewPlan[currentTopicIndex].hintCount =
        (currentTopic.hintCount || 0) + 1;
      const existingHints = Array.isArray(currentTurn.hints) ? currentTurn.hints : [];
      locked.turns[expectedTurnIndex] = {
        ...currentTurn,
        hints: [
          ...existingHints,
          {
            text: hintText,
            briefFeedback: llmResult.briefFeedback,
            idempotencyKey,
            createdAt: finishedAt,
          },
        ],
      };
      locked.status = 'IN_PROGRESS';
      locked.lockedAt = null;
      locked.lastActivityAt = finishedAt;
      locked.markModified('interviewPlan');
      locked.markModified('turns');
      await locked.save();

      return {
        sessionStatus: 'IN_PROGRESS',
        currentTurnIndex: locked.currentTurnIndex,
        currentTopicIndex: locked.currentTopicIndex,
        answeredTopicsCount: locked.answeredTopicsCount,
        nextAction: 'HINT',
        hintText,
        previousTurn: {
          turnIndex: expectedTurnIndex,
          answerText: null,
          briefFeedback: llmResult.briefFeedback,
        },
        nextTurn: null,
        topicControls: {
          canRequestHint: false,
          remainingFollowUps: Math.max(
            0,
            MAX_FOLLOW_UPS_PER_TOPIC - (currentTopic.followUpCount || 0)
          ),
        },
        reportId: null,
      };
    }

    // Case B: ANSWER or SKIP — record candidate response on current turn
    locked.turns[expectedTurnIndex] = {
      ...currentTurn,
      answerText: action === 'ANSWER' ? answerText : null,
      inputMode: action === 'ANSWER' ? inputMode : null,
      isSkipped: action === 'SKIP',
      briefFeedback: llmResult.briefFeedback,
      idempotencyKey,
      answeredAt: finishedAt,
    };

    if (
      llmResult.updatedRollingSummary &&
      (shouldUpdateSummary || !locked.rollingSummary)
    ) {
      locked.rollingSummary = llmResult.updatedRollingSummary;
    }

    const answeredTopicIndices = getAnsweredTopicIndices(locked.turns);
    locked.answeredTopicsCount = answeredTopicIndices.length;

    // Sub-case B1: FOLLOW_UP within same topic
    if (finalAction === 'FOLLOW_UP') {
      const nextTurnIndex = expectedTurnIndex + 1;
      const nextTurn = {
        turnIndex: nextTurnIndex,
        topicIndex: currentTopicIndex,
        turnType: 'FOLLOW_UP',
        questionText:
          llmResult.nextMessageText ||
          'Bạn có thể đào sâu thêm về cách xử lý edge case hoặc trade-off trong phương án bạn vừa nêu không?',
        answerText: null,
        inputMode: null,
        isSkipped: false,
        briefFeedback: null,
        idempotencyKey: null,
        hints: [],
        askedAt: finishedAt,
        answeredAt: null,
      };

      locked.interviewPlan[currentTopicIndex].followUpCount =
        (currentTopic.followUpCount || 0) + 1;
      locked.turns.push(nextTurn);
      locked.currentTurnIndex = nextTurnIndex;
      locked.status = 'IN_PROGRESS';
      locked.lockedAt = null;
      locked.lastActivityAt = finishedAt;
      locked.markModified('interviewPlan');
      locked.markModified('turns');
      await locked.save();

      return {
        sessionStatus: 'IN_PROGRESS',
        currentTurnIndex: nextTurnIndex,
        currentTopicIndex,
        answeredTopicsCount: locked.answeredTopicsCount,
        nextAction: 'FOLLOW_UP',
        previousTurn: {
          turnIndex: expectedTurnIndex,
          answerText: locked.turns[expectedTurnIndex].answerText,
          briefFeedback: llmResult.briefFeedback,
        },
        nextTurn,
        topicControls: {
          canRequestHint:
            (locked.interviewPlan[currentTopicIndex].hintCount || 0) <
            MAX_HINTS_PER_TOPIC,
          remainingFollowUps: Math.max(
            0,
            MAX_FOLLOW_UPS_PER_TOPIC -
              locked.interviewPlan[currentTopicIndex].followUpCount
          ),
        },
        reportId: null,
      };
    }

    // Mark current topic finished before moving on or completing
    const topicHasAnswer = answeredTopicIndices.includes(currentTopicIndex);
    locked.interviewPlan[currentTopicIndex].status = topicHasAnswer
      ? 'COMPLETED'
      : 'SKIPPED';

    // Sub-case B2: NEXT_TOPIC
    if (finalAction === 'NEXT_TOPIC') {
      const nextTopicIndex = currentTopicIndex + 1;
      const nextTopic = locked.interviewPlan[nextTopicIndex];
      const nextTurnIndex = expectedTurnIndex + 1;
      const nextTurn = {
        turnIndex: nextTurnIndex,
        topicIndex: nextTopicIndex,
        turnType: 'MAIN',
        questionText:
          llmResult.nextMessageText ||
          `Chúng ta chuyển sang chủ đề tiếp theo (${nextTopic?.topicName || ''}): Bạn hãy chia sẻ cách tiếp cận và kinh nghiệm thực tế của bạn về chủ đề này?`,
        answerText: null,
        inputMode: null,
        isSkipped: false,
        briefFeedback: null,
        idempotencyKey: null,
        hints: [],
        askedAt: finishedAt,
        answeredAt: null,
      };

      if (locked.interviewPlan[nextTopicIndex]) {
        locked.interviewPlan[nextTopicIndex].status = 'ACTIVE';
      }
      locked.turns.push(nextTurn);
      locked.currentTopicIndex = nextTopicIndex;
      locked.currentTurnIndex = nextTurnIndex;
      locked.status = 'IN_PROGRESS';
      locked.lockedAt = null;
      locked.lastActivityAt = finishedAt;
      locked.markModified('interviewPlan');
      locked.markModified('turns');
      await locked.save();

      return {
        sessionStatus: 'IN_PROGRESS',
        currentTurnIndex: nextTurnIndex,
        currentTopicIndex: nextTopicIndex,
        answeredTopicsCount: locked.answeredTopicsCount,
        nextAction: 'NEXT_TOPIC',
        previousTurn: {
          turnIndex: expectedTurnIndex,
          answerText: locked.turns[expectedTurnIndex].answerText,
          briefFeedback: llmResult.briefFeedback,
        },
        nextTurn,
        topicControls: {
          canRequestHint: true,
          remainingFollowUps: MAX_FOLLOW_UPS_PER_TOPIC,
        },
        reportId: null,
      };
    }

    // Sub-case B3: COMPLETE (last topic done or 15-turn cap reached)
    locked.markModified('interviewPlan');
    locked.markModified('turns');

    if (answeredTopicIndices.length < MIN_TOPICS_FOR_SCORECARD) {
      locked.status = 'ABANDONED';
      locked.isActive = false;
      locked.lockedAt = null;
      locked.lastActivityAt = finishedAt;
      await locked.save();

      return {
        sessionStatus: 'ABANDONED',
        currentTurnIndex: locked.currentTurnIndex,
        currentTopicIndex,
        answeredTopicsCount: answeredTopicIndices.length,
        nextAction: 'COMPLETE',
        previousTurn: {
          turnIndex: expectedTurnIndex,
          answerText: locked.turns[expectedTurnIndex].answerText,
          briefFeedback: llmResult.briefFeedback,
        },
        nextTurn: null,
        topicControls: { canRequestHint: false, remainingFollowUps: 0 },
        reportId: null,
        abandonedSummary:
          'Phiên phỏng vấn kết thúc với ít hơn 2 chủ đề được trả lời nên hệ thống không xuất Scorecard chính thức.',
      };
    }

    locked.status = 'SCORING';
    await locked.save();

    const { report } = await scoreAndCompleteSession({
      session: locked,
      userId,
      answeredTopicIndices,
    });

    return {
      sessionStatus: 'COMPLETED',
      currentTurnIndex: locked.currentTurnIndex,
      currentTopicIndex,
      answeredTopicsCount: answeredTopicIndices.length,
      nextAction: 'COMPLETE',
      previousTurn: {
        turnIndex: expectedTurnIndex,
        answerText: locked.turns[expectedTurnIndex].answerText,
        briefFeedback: llmResult.briefFeedback,
      },
      nextTurn: null,
      topicControls: { canRequestHint: false, remainingFollowUps: 0 },
      reportId: report._id.toString(),
    };
  } catch (err) {
    // Rollback atomic lock on any LLM or processing error (EC-INT-06)
    await InterviewSession.updateOne(
      { _id: sessionId, status: { $in: ['PROCESSING_TURN', 'SCORING'] } },
      { $set: { status: 'IN_PROGRESS', lockedAt: null } }
    );
    throw err;
  }
}

export async function endInterview({ userId, sessionId }) {
  assertObjectId(sessionId, 'phiên phỏng vấn');

  const session = await InterviewSession.findOne({ _id: sessionId, userId });
  if (!session) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy phiên phỏng vấn.');
  }

  if (session.status === 'COMPLETED' && session.reportId) {
    const existingReport = await EvaluationReport.findById(session.reportId).lean();
    return {
      sessionStatus: 'COMPLETED',
      answeredTopicsCount: session.answeredTopicsCount,
      totalTopicsCount: session.totalTopicsCount,
      isPartial: existingReport?.interviewScorecard?.isPartial ?? false,
      includeInDefaultAvg:
        existingReport?.interviewScorecard?.includeInDefaultAvg ?? true,
      reportId: session.reportId.toString(),
      abandonedSummary: null,
    };
  }

  if (session.status === 'ABANDONED') {
    return {
      sessionStatus: 'ABANDONED',
      answeredTopicsCount: session.answeredTopicsCount,
      totalTopicsCount: session.totalTopicsCount,
      isPartial: true,
      includeInDefaultAvg: false,
      reportId: null,
      abandonedSummary:
        'Phiên phỏng vấn đã dừng sớm với ít hơn 2 chủ đề được trả lời nên không tạo Scorecard.',
    };
  }

  await unlockIfLeaseExpired(session);
  if (session.status === 'PROCESSING_TURN' || session.status === 'SCORING') {
    throw new AppError(
      409,
      'TURN_IN_PROGRESS',
      'AI đang xử lý lượt hiện tại. Vui lòng đợi hoàn tất trước khi kết thúc phiên.'
    );
  }

  const answeredTopicIndices = getAnsweredTopicIndices(session.turns);
  const k = answeredTopicIndices.length;
  const n = session.totalTopicsCount || session.interviewPlan.length || 5;

  // CF-05: K < 2 -> ABANDONED, no EvaluationReport
  if (k < MIN_TOPICS_FOR_SCORECARD) {
    session.status = 'ABANDONED';
    session.isActive = false;
    session.lockedAt = null;
    session.answeredTopicsCount = k;
    session.lastActivityAt = new Date();
    await session.save();

    return {
      sessionStatus: 'ABANDONED',
      answeredTopicsCount: k,
      totalTopicsCount: n,
      isPartial: true,
      includeInDefaultAvg: false,
      reportId: null,
      abandonedSummary:
        k === 1
          ? 'Bạn mới hoàn thành 1 chủ đề. Hệ thống cần tối thiểu 2 chủ đề để chấm Scorecard khách quan (phiên này không tính vào điểm trung bình).'
          : 'Bạn đã kết thúc phiên trước khi trả lời câu hỏi nào. Không tạo báo cáo Scorecard.',
    };
  }

  // CF-05: K >= 2 -> SCORING -> COMPLETED + Scorecard
  const previousStatus = session.status;
  session.status = 'SCORING';
  session.lockedAt = new Date();
  await session.save();

  try {
    const { report, interviewScorecard } = await scoreAndCompleteSession({
      session,
      userId,
      answeredTopicIndices,
    });

    return {
      sessionStatus: 'COMPLETED',
      answeredTopicsCount: k,
      totalTopicsCount: n,
      isPartial: interviewScorecard.isPartial,
      includeInDefaultAvg: interviewScorecard.includeInDefaultAvg,
      reportId: report._id.toString(),
      abandonedSummary: null,
    };
  } catch (err) {
    session.status = previousStatus;
    session.lockedAt = null;
    await session.save();
    throw err;
  }
}

export async function getInterviewScorecard({ userId, sessionId }) {
  assertObjectId(sessionId, 'phiên phỏng vấn');

  const session = await InterviewSession.findOne({ _id: sessionId, userId })
    .populate('workspaceId', 'title')
    .lean();
  if (!session) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy phiên phỏng vấn.');
  }

  if (!session.reportId) {
    throw new AppError(
      404,
      'RESOURCE_NOT_FOUND',
      'Phiên phỏng vấn này chưa có Scorecard (chưa hoàn tất hoặc dừng sớm dưới 2 chủ đề).'
    );
  }

  const report = await EvaluationReport.findOne({
    _id: session.reportId,
    userId,
    reportType: 'INTERVIEW_SCORECARD',
  }).lean();

  if (!report) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy báo cáo Scorecard.');
  }

  return {
    id: report._id.toString(),
    sessionId: session._id.toString(),
    workspaceId:
      session.workspaceId?._id?.toString() || session.workspaceId.toString(),
    workspaceTitle: session.workspaceId?.title || '',
    reportType: report.reportType,
    targetLevel: report.targetLevel,
    cvVersionNumber: report.cvVersionNumber,
    rubricSnapshot: report.rubricSnapshot,
    totalScore: report.totalScore,
    interviewScorecard: report.interviewScorecard,
    createdAt: report.createdAt,
  };
}

export async function listWorkspaceInterviews({ userId, workspaceId }) {
  assertObjectId(workspaceId, 'Job Workspace');

  const workspace = await JobWorkspace.findOne({ _id: workspaceId, userId }).lean();
  if (!workspace) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy Job Workspace.');
  }

  const sessions = await InterviewSession.find({ userId, workspaceId })
    .sort({ createdAt: -1 })
    .lean();

  const reportIds = sessions.map((s) => s.reportId).filter(Boolean);
  const reports = reportIds.length
    ? await EvaluationReport.find(
        { _id: { $in: reportIds } },
        { totalScore: 1, 'interviewScorecard.isPartial': 1 }
      ).lean()
    : [];
  const reportMap = new Map(reports.map((r) => [r._id.toString(), r]));

  return sessions.map((s) => {
    const rep = s.reportId ? reportMap.get(s.reportId.toString()) : null;
    return {
      id: s._id.toString(),
      cvVersionId: s.cvVersionId.toString(),
      cvVersionNumber: s.contextSnapshot?.cvVersionNumber || 1,
      targetLevel: s.targetLevel,
      status: s.status,
      isActive: s.isActive,
      answeredTopicsCount: s.answeredTopicsCount,
      totalTopicsCount: s.totalTopicsCount,
      turnsCount: s.turns?.length || 0,
      reportId: s.reportId ? s.reportId.toString() : null,
      totalScore: rep?.totalScore ?? null,
      isPartial: rep?.interviewScorecard?.isPartial ?? false,
      lastActivityAt: s.lastActivityAt,
      createdAt: s.createdAt,
    };
  });
}
