import { z } from 'zod';
import { objectIdSchema } from './common.schema.js';

export const INTERVIEW_TOPIC_TAGS = [
  'Database',
  'REST API',
  'Auth/Security',
  'Frontend/React',
  'JavaScript/Node.js',
  'DSA & CS Fundamentals',
  'System Thinking',
  'Testing & QA',
  'DevOps & Deployment',
  'Git & Workflow',
  'Performance & Caching',
  'Project Architecture',
];

export const uuidV4Schema = z
  .string()
  .trim()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    'Idempotency-Key phải là UUID v4 hợp lệ'
  );

export const startInterviewSchema = z.object({
  cvVersionId: objectIdSchema,
});

export const submitTurnSchema = z
  .object({
    expectedTurnIndex: z.number().int().min(0).max(20),
    action: z.enum(['ANSWER', 'HINT', 'SKIP']),
    answerText: z.string().trim().max(3000, 'Câu trả lời tối đa 3.000 ký tự').optional().nullable(),
    inputMode: z.enum(['text', 'voice_edited']).optional().default('text'),
  })
  .superRefine((val, ctx) => {
    if (val.action === 'ANSWER') {
      const text = (val.answerText || '').trim();
      if (text.length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answerText'],
          message: 'Câu trả lời cần ít nhất 10 ký tự để AI đánh giá chính xác',
        });
      }
    }
  });

export const endInterviewSchema = z.object({
  reason: z.string().trim().max(100).optional(),
});

// ---------------------------------------------------------------------------
// LLM Structured Output Schemas (AI_ARCHITECTURE.md §4.3)
// ---------------------------------------------------------------------------

function normalizeTopicTag(raw) {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (INTERVIEW_TOPIC_TAGS.includes(trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower.includes('sql') || lower.includes('data') || lower.includes('db') || lower.includes('warehouse') || lower.includes('etl') || lower.includes('bi')) {
    return 'Database';
  }
  if (lower.includes('api') || lower.includes('rest') || lower.includes('http')) return 'REST API';
  if (lower.includes('auth') || lower.includes('sec') || lower.includes('jwt')) return 'Auth/Security';
  if (lower.includes('react') || lower.includes('front') || lower.includes('ui')) return 'Frontend/React';
  if (lower.includes('node') || lower.includes('js') || lower.includes('javascript') || lower.includes('typescript')) return 'JavaScript/Node.js';
  if (lower.includes('algo') || lower.includes('dsa') || lower.includes('oop')) return 'DSA & CS Fundamentals';
  if (lower.includes('test') || lower.includes('qa')) return 'Testing & QA';
  if (lower.includes('devops') || lower.includes('docker') || lower.includes('cloud') || lower.includes('deploy') || lower.includes('ci')) return 'DevOps & Deployment';
  if (lower.includes('git')) return 'Git & Workflow';
  if (lower.includes('perf') || lower.includes('cache') || lower.includes('redis') || lower.includes('opt')) return 'Performance & Caching';
  if (lower.includes('system') || lower.includes('scal') || lower.includes('analytic') || lower.includes('pipeline')) return 'System Thinking';
  return 'Project Architecture';
}

export const interviewPlanItemLlmSchema = z.object({
  topicIndex: z.number().int().min(0).max(4),
  topicName: z.string().trim().min(5).max(160),
  topicTag: z.preprocess(normalizeTopicTag, z.enum(INTERVIEW_TOPIC_TAGS)),
  sourceAnchor: z.string().trim().min(2).max(160),
});

export const interviewInitLlmSchema = z
  .object({
    interviewPlan: z.array(interviewPlanItemLlmSchema).length(5),
    openingQuestion: z.string().trim().min(20).max(1000),
  })
  .superRefine((val, ctx) => {
    const indices = new Set(val.interviewPlan.map((t) => t.topicIndex));
    if (indices.size !== 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['interviewPlan'],
        message: 'interviewPlan phải chứa đúng 5 topicIndex duy nhất từ 0 đến 4',
      });
    }
  });

export const interviewTurnLlmSchema = z.object({
  answerDepth: z.enum(['DEEP', 'SHALLOW', 'OFF_TOPIC', 'UNABLE']),
  briefFeedback: z.string().trim().min(5).max(600),
  recommendedNextAction: z.enum(['FOLLOW_UP', 'HINT', 'NEXT_TOPIC', 'COMPLETE']),
  nextMessageText: z.string().trim().min(10).max(1200).nullable(),
  updatedRollingSummary: z.string().trim().max(1500),
});

const axisEvaluationLlmSchema = z.object({
  evidence: z.string().trim().min(10).max(500),
  score: z.number().int().min(0).max(5),
});

export const starOutlineLlmSchema = z.object({
  situation: z.string().trim().min(5).max(400),
  task: z.string().trim().min(5).max(400),
  action: z.string().trim().min(5).max(600),
  result: z.string().trim().min(5).max(400),
});

export const topicEvaluationLlmSchema = z.object({
  topicIndex: z.number().int().min(0).max(4),
  axes: z.object({
    technical: axisEvaluationLlmSchema,
    structure: axisEvaluationLlmSchema,
    practical: axisEvaluationLlmSchema,
  }),
  strengths: z.array(z.string().trim().min(3).max(300)).min(1).max(3),
  improvements: z.array(z.string().trim().min(3).max(300)).min(1).max(3),
  idealAnswerOutline: z.string().trim().min(15).max(1000),
  starOutline: starOutlineLlmSchema.optional().nullable().default(null),
});

export const interviewScorecardLlmSchema = z.object({
  topicEvaluations: z.array(topicEvaluationLlmSchema).min(1).max(5),
  overallFeedback: z.string().trim().min(15).max(1500),
});
