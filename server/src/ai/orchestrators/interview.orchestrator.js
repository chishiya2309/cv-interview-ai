import {
  interviewInitLlmSchema,
  interviewScorecardLlmSchema,
  interviewTurnLlmSchema,
} from '@cv-ai/shared/schemas/interview.schema.js';
import {
  maskParsedCvDataInRam,
  maskPiiInRam,
} from '../guardrails/pii.masker.js';
import {
  detectPromptInjection,
  wrapUntrustedXml,
} from '../guardrails/injection.guard.js';
import { generateStructuredOutput } from '../gateway/llm.gateway.js';
import {
  buildInterviewInitSystemPrompt,
  INTERVIEW_INIT_JSON_SCHEMA,
} from '../prompts/v1.0/interviewInit.prompt.js';
import {
  buildInterviewTurnSystemPrompt,
  INTERVIEW_TURN_JSON_SCHEMA,
} from '../prompts/v1.0/interviewTurn.prompt.js';
import {
  buildInterviewScorecardSystemPrompt,
  INTERVIEW_SCORECARD_JSON_SCHEMA,
} from '../prompts/v1.0/interviewScorecard.prompt.js';

function compactCvForInterviewInit(parsedData = {}) {
  return {
    summary: (parsedData.summary || '').slice(0, 350),
    skills: (parsedData.skills || []).slice(0, 25),
    projects: (parsedData.projects || []).slice(0, 4).map((p) => ({
      name: p.name,
      role: p.role,
      techStack: (p.techStack || []).slice(0, 8),
      highlights: (p.highlights || []).slice(0, 2).map((h) => h.slice(0, 220)),
    })),
    experiences: (parsedData.experiences || []).slice(0, 3).map((e) => ({
      company: e.company,
      title: e.title,
      duration: e.duration,
    })),
  };
}

export async function orchestrateInterviewInit({
  userId,
  targetLevel,
  parsedData,
  jdText,
  missingRequiredSkills = [],
}) {
  const maskedCv = maskParsedCvDataInRam(compactCvForInterviewInit(parsedData));
  const maskedJd = maskPiiInRam((jdText || '').slice(0, 2200));
  const cvJson = JSON.stringify(maskedCv);
  const injection = detectPromptInjection(`${cvJson}\n${maskedJd}`);

  const userPrompt = [
    `Cấp độ ứng tuyển (targetLevel): ${targetLevel}`,
    missingRequiredSkills.length > 0
      ? `Kỹ năng JD còn thiếu từ bước phân tích CV: ${missingRequiredSkills.slice(0, 8).join(', ')}`
      : 'Kỹ năng JD cơ bản đã khớp trên CV.',
    'Tóm tắt CV ứng viên (đã che mờ PII):',
    wrapUntrustedXml('candidate_cv_data', cvJson),
    'Mô tả công việc (JD):',
    wrapUntrustedXml('job_description_data', maskedJd),
  ].join('\n\n');

  const result = await generateStructuredOutput({
    userId,
    taskType: 'INTERVIEW_INIT',
    systemPrompt: buildInterviewInitSystemPrompt(targetLevel),
    userPrompt,
    jsonSchema: INTERVIEW_INIT_JSON_SCHEMA,
    zodSchema: interviewInitLlmSchema,
    timeoutMs: 90_000,
    injectionSuspected: injection.suspected,
  });

  // Sort plan deterministically by topicIndex 0..4
  const sortedPlan = [...result.interviewPlan].sort(
    (a, b) => a.topicIndex - b.topicIndex
  );

  return {
    interviewPlan: sortedPlan,
    openingQuestion: result.openingQuestion,
  };
}

export async function orchestrateInterviewTurn({
  userId,
  targetLevel,
  contextSnapshot,
  interviewPlan,
  currentTopicIndex,
  rollingSummary,
  recentTurns,
  currentQuestion,
  candidateAction,
  answerText,
  inputMode,
  allowedActions,
  shouldUpdateSummary,
}) {
  const maskedAnswer = answerText ? maskPiiInRam(answerText) : '';
  const injection = detectPromptInjection(maskedAnswer);
  const currentTopic = interviewPlan[currentTopicIndex];
  const nextTopic = interviewPlan[currentTopicIndex + 1] || null;

  const recentTurnsText = recentTurns
    .map(
      (t) =>
        `[Lượt ${t.turnIndex} - Chủ đề ${t.topicIndex} (${t.turnType})]\nHỏi: ${t.questionText}\nTrả lời: ${
          t.isSkipped ? '(Ứng viên bỏ qua)' : t.answerText || '(Chưa trả lời)'
        }`
    )
    .join('\n\n');

  const userPrompt = [
    `Cấp độ: ${targetLevel} | Hành động được phép: [${allowedActions.join(', ')}]`,
    `Tóm tắt CV: ${contextSnapshot?.cvSummary || ''}`,
    `Tóm tắt JD: ${contextSnapshot?.jdSummary || ''}`,
    `Chủ đề hiện tại (#${currentTopicIndex}): ${currentTopic?.topicName} [${currentTopic?.topicTag}] (Mỏ neo: ${currentTopic?.sourceAnchor})`,
    nextTopic
      ? `Chủ đề kế tiếp (#${currentTopicIndex + 1}): ${nextTopic.topicName} [${nextTopic.topicTag}] (Mỏ neo: ${nextTopic.sourceAnchor})`
      : 'Đây là chủ đề CUỐI CÙNG của buổi phỏng vấn.',
    rollingSummary
      ? `Rolling Summary các lượt trước:\n${rollingSummary}`
      : 'Chưa có Rolling Summary (đang ở các lượt đầu).',
    recentTurnsText ? `2 lượt trao đổi gần nhất:\n${recentTurnsText}` : '',
    `Câu hỏi vừa đặt cho ứng viên:\n${currentQuestion}`,
    `Hành động của ứng viên: ${candidateAction} (inputMode: ${inputMode || 'text'})`,
    candidateAction === 'ANSWER'
      ? `Câu trả lời của ứng viên:\n${wrapUntrustedXml('candidate_answer', maskedAnswer)}`
      : candidateAction === 'HINT'
        ? 'Ứng viên đang bí và xin 1 gợi ý nhỏ mở hướng tư duy.'
        : 'Ứng viên chọn bỏ qua câu hỏi này.',
  ]
    .filter(Boolean)
    .join('\n\n');

  return generateStructuredOutput({
    userId,
    taskType: 'INTERVIEW_TURN',
    systemPrompt: buildInterviewTurnSystemPrompt({
      targetLevel,
      allowedActions,
      shouldUpdateSummary,
    }),
    userPrompt,
    jsonSchema: INTERVIEW_TURN_JSON_SCHEMA,
    zodSchema: interviewTurnLlmSchema,
    timeoutMs: 60_000,
    injectionSuspected: injection.suspected,
  });
}

export async function orchestrateInterviewScorecard({
  userId,
  targetLevel,
  contextSnapshot,
  interviewPlan,
  turns,
  answeredTopicIndices,
}) {
  const transcriptLines = turns
    .filter((t) => answeredTopicIndices.includes(t.topicIndex))
    .map((t) => {
      const topic = interviewPlan[t.topicIndex];
      const safeAns = t.isSkipped
        ? '(Ứng viên bỏ qua câu hỏi này)'
        : maskPiiInRam(t.answerText || '(Chưa trả lời)');
      return `[Chủ đề #${t.topicIndex}: ${topic?.topicName || ''}] (${t.turnType})\n- Câu hỏi: ${t.questionText}\n- Trả lời: ${safeAns}`;
    })
    .join('\n\n');

  const injection = detectPromptInjection(transcriptLines);

  const userPrompt = [
    `Cấp độ đánh giá (targetLevel): ${targetLevel}`,
    `Danh sách topicIndex cần chấm (answeredTopicIndices): [${answeredTopicIndices.join(', ')}]`,
    `Tóm tắt CV: ${contextSnapshot?.cvSummary || ''}`,
    `Tóm tắt JD: ${contextSnapshot?.jdSummary || ''}`,
    'Toàn bộ lịch sử hội thoại các chủ đề đã trả lời:',
    wrapUntrustedXml('interview_transcript', transcriptLines),
  ].join('\n\n');

  return generateStructuredOutput({
    userId,
    taskType: 'INTERVIEW_SCORE',
    systemPrompt: buildInterviewScorecardSystemPrompt(targetLevel),
    userPrompt,
    jsonSchema: INTERVIEW_SCORECARD_JSON_SCHEMA,
    zodSchema: interviewScorecardLlmSchema,
    timeoutMs: 60_000,
    injectionSuspected: injection.suspected,
  });
}
