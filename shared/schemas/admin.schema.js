import { z } from 'zod';
import { targetLevelSchema } from './common.schema.js';

export const observabilityQuerySchema = z.object({
  range: z.enum(['24h', '7d', '30d']).optional().default('7d'),
});

export const adminUsersQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  status: z.enum(['active', 'locked', '']).optional().default(''),
  role: z.enum(['candidate', 'admin', '']).optional().default(''),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'locked']),
  lockReason: z.string().trim().max(300).nullable().optional(),
});

const nullableQuotaInt = z.number().int().min(0).max(500).nullable().optional();

export const updateUserQuotaSchema = z.object({
  dailyCvQuota: nullableQuotaInt,
  dailyInterviewQuota: nullableQuotaInt,
  dailyParseQuota: nullableQuotaInt,
});

export const updateGlobalQuotasSchema = z.object({
  defaultDailyCvQuota: z.number().int().min(1).max(200),
  defaultDailyInterviewQuota: z.number().int().min(1).max(100),
  defaultDailyParseQuota: z.number().int().min(1).max(500),
});

const weightInt = z.number().int().min(0).max(100);

const cvWeightsSchema = z
  .object({
    C1: weightInt,
    C2: weightInt,
    C3: weightInt,
    C4: weightInt,
    C5: weightInt,
  })
  .refine((w) => w.C1 + w.C2 + w.C3 + w.C4 + w.C5 === 100, {
    message: 'Tổng trọng số 5 tiêu chí CV (C1..C5) phải bằng đúng 100%',
  });

const interviewWeightsSchema = z
  .object({
    technical: weightInt,
    structure: weightInt,
    practical: weightInt,
  })
  .refine((w) => w.technical + w.structure + w.practical === 100, {
    message: 'Tổng trọng số 3 trục Phỏng vấn phải bằng đúng 100%',
  });

const levelRubricSchema = z.object({
  cvWeights: cvWeightsSchema,
  interviewWeights: interviewWeightsSchema,
});

export const updateRubricsSchema = z.object({
  rubrics: z.object({
    Intern: levelRubricSchema,
    Fresher: levelRubricSchema,
    Junior: levelRubricSchema,
  }),
});

export const createSampleJdSchema = z.object({
  title: z.string().trim().min(5, 'Tiêu đề tối thiểu 5 ký tự').max(120),
  roleCategory: z.enum(['Backend', 'Frontend', 'Fullstack', 'Mobile', 'QA']),
  targetLevel: targetLevelSchema,
  jdText: z
    .string()
    .trim()
    .min(100, 'Nội dung JD mẫu cần tối thiểu 100 ký tự')
    .max(15000),
  isActive: z.boolean().optional().default(true),
});

export const updateSampleJdSchema = z
  .object({
    title: z.string().trim().min(5).max(120).optional(),
    roleCategory: z.enum(['Backend', 'Frontend', 'Fullstack', 'Mobile', 'QA']).optional(),
    targetLevel: targetLevelSchema.optional(),
    jdText: z.string().trim().min(100).max(15000).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Cần cung cấp ít nhất một trường để cập nhật',
  });
