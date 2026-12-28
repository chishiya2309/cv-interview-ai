// Deterministic 3-axis Interview Scorecard calculator & hard DB action guardrails (CF-05, FR-C10)

export const MAX_FOLLOW_UPS_PER_TOPIC = 2;
export const MAX_HINTS_PER_TOPIC = 1;
export const MAX_SESSION_TURNS = 15;
export const MIN_TOPICS_FOR_SCORECARD = 2;

function round1(val) {
  return Math.round(val * 10) / 10;
}

function round2(val) {
  return Math.round(val * 100) / 100;
}

/**
 * Compute allowed next actions strictly from hard DB counters (never trust LLM self-counting).
 */
export function computeAllowedActions({
  candidateAction,
  currentTopicIndex,
  totalTopicsCount,
  followUpCount,
  hintCount,
  totalTurnsCount,
}) {
  const isLastTopic = currentTopicIndex >= totalTopicsCount - 1;
  const reachedTurnCap = totalTurnsCount >= MAX_SESSION_TURNS;

  if (reachedTurnCap) {
    return ['COMPLETE'];
  }

  if (candidateAction === 'HINT') {
    if (hintCount < MAX_HINTS_PER_TOPIC) {
      return ['HINT'];
    }
    return isLastTopic ? ['COMPLETE'] : ['NEXT_TOPIC'];
  }

  if (candidateAction === 'SKIP') {
    return isLastTopic ? ['COMPLETE'] : ['NEXT_TOPIC'];
  }

  // candidateAction === 'ANSWER'
  const allowed = [];
  if (followUpCount < MAX_FOLLOW_UPS_PER_TOPIC) {
    allowed.push('FOLLOW_UP');
  }
  if (isLastTopic) {
    allowed.push('COMPLETE');
  } else {
    allowed.push('NEXT_TOPIC');
  }
  return allowed;
}

/**
 * Deterministically resolve the final next action, overriding LLM if it picks a disallowed action.
 */
export function resolveNextAction(recommendedAction, allowedActions) {
  if (allowedActions.includes(recommendedAction)) {
    return recommendedAction;
  }
  if (allowedActions.includes('NEXT_TOPIC')) return 'NEXT_TOPIC';
  if (allowedActions.includes('COMPLETE')) return 'COMPLETE';
  return allowedActions[0];
}

/**
 * Deterministically compute 3-axis Scorecard from LLM BARS 0..5 scores and active rubric weights.
 */
export function calculateInterviewScorecard({
  llmScorecard,
  interviewPlan,
  answeredTopicIndices,
  interviewWeights,
}) {
  const { technical: wTech, structure: wStruct, practical: wPrac } = interviewWeights;
  const weightSum = wTech + wStruct + wPrac;
  if (weightSum !== 100) {
    throw new Error(`Invalid interviewWeights sum (${weightSum}); expected 100`);
  }

  const planByIndex = new Map(interviewPlan.map((t) => [t.topicIndex, t]));
  const evalByIndex = new Map(llmScorecard.topicEvaluations.map((e) => [e.topicIndex, e]));

  const topicEvaluations = answeredTopicIndices.map((topicIndex) => {
    const planItem = planByIndex.get(topicIndex) || {
      topicName: `Chủ đề ${topicIndex + 1}`,
      topicTag: 'Project Architecture',
    };
    const rawEval = evalByIndex.get(topicIndex);

    const techScore = rawEval?.axes?.technical?.score ?? 0;
    const structScore = rawEval?.axes?.structure?.score ?? 0;
    const pracScore = rawEval?.axes?.practical?.score ?? 0;

    const topicScore = round1(
      (techScore / 5) * wTech + (structScore / 5) * wStruct + (pracScore / 5) * wPrac
    );

    return {
      topicIndex,
      topicName: planItem.topicName,
      topicTag: planItem.topicTag,
      topicScore,
      axes: {
        technical: {
          score: techScore,
          evidence:
            rawEval?.axes?.technical?.evidence ||
            'Chưa có đủ dẫn chứng kỹ thuật chi tiết trong câu trả lời.',
        },
        structure: {
          score: structScore,
          evidence:
            rawEval?.axes?.structure?.evidence ||
            'Câu trả lời còn ngắn gọn, chưa thể hiện rõ cấu trúc trình bày.',
        },
        practical: {
          score: pracScore,
          evidence:
            rawEval?.axes?.practical?.evidence ||
            'Chưa liên hệ sâu với tình huống thực tế trong dự án.',
        },
      },
      strengths: rawEval?.strengths?.length
        ? rawEval.strengths
        : ['Đã tham gia trả lời câu hỏi theo đúng chủ đề.'],
      improvements: rawEval?.improvements?.length
        ? rawEval.improvements
        : ['Cần giải thích rõ cơ chế hoạt động và ví dụ thực tế từ dự án trên CV.'],
      idealAnswerOutline:
        rawEval?.idealAnswerOutline ||
        'Trình bày khái niệm cốt lõi → cách triển khai trong dự án thực tế → đánh đổi (trade-off) và cách xử lý lỗi.',
      starOutline:
        rawEval?.starOutline &&
        rawEval.starOutline.situation &&
        rawEval.starOutline.task &&
        rawEval.starOutline.action &&
        rawEval.starOutline.result
          ? {
              situation: rawEval.starOutline.situation,
              task: rawEval.starOutline.task,
              action: rawEval.starOutline.action,
              result: rawEval.starOutline.result,
            }
          : null,
    };
  });

  const k = topicEvaluations.length;
  const n = interviewPlan.length || 5;

  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

  const axisAverages = {
    technical: round1(avg(topicEvaluations.map((t) => t.axes.technical.score))),
    structure: round1(avg(topicEvaluations.map((t) => t.axes.structure.score))),
    practical: round1(avg(topicEvaluations.map((t) => t.axes.practical.score))),
  };

  const totalScore = round1(avg(topicEvaluations.map((t) => t.topicScore)));
  const completionRatio = round2(k / n);
  const isPartial = k < n;
  const includeInDefaultAvg = k / n >= 0.5;

  return {
    totalScore,
    interviewScorecard: {
      answeredTopicsCount: k,
      totalTopicsCount: n,
      completionRatio,
      isPartial,
      includeInDefaultAvg,
      axisAverages,
      topicEvaluations,
      overallFeedback: llmScorecard.overallFeedback,
    },
  };
}
