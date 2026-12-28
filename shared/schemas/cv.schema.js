import { z } from 'zod';

export const projectItemSchema = z.object({
  name: z.string().trim().min(1, 'Tên dự án không được để trống.').max(150),
  role: z.string().trim().max(120).default(''),
  techStack: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
  highlights: z.array(z.string().trim().min(1).max(600)).max(15).default([]),
});

export const experienceItemSchema = z.object({
  company: z.string().trim().min(1, 'Tên công ty không được để trống.').max(150),
  title: z.string().trim().max(120).default(''),
  duration: z.string().trim().max(80).default(''),
  highlights: z.array(z.string().trim().min(1).max(600)).max(15).default([]),
});

export const educationItemSchema = z.object({
  school: z.string().trim().min(1, 'Tên trường không được để trống.').max(150),
  major: z.string().trim().max(120).default(''),
  gpa: z.string().trim().max(40).nullable().default(null),
  period: z.string().trim().max(80).default(''),
});

export const parsedCvDataSchema = z.object({
  summary: z.string().trim().max(2000).default(''),
  skills: z.array(z.string().trim().min(1).max(80)).max(80).default([]),
  projects: z.array(projectItemSchema).max(20).default([]),
  experiences: z.array(experienceItemSchema).max(20).default([]),
  education: z.array(educationItemSchema).max(10).default([]),
});

export const pastedCvRequestSchema = z.object({
  pastedText: z
    .string()
    .trim()
    .min(300, 'Nội dung CV dán trực tiếp phải có ít nhất 300 ký tự.')
    .max(20000, 'Nội dung CV không được vượt quá 20.000 ký tự.'),
});

export const updateCvDraftSchema = z.object({
  parsedData: parsedCvDataSchema,
});

export const analyzeCvRequestSchema = z.object({
  parsedData: parsedCvDataSchema.optional(),
});

// --- Structured Output Schemas for AI Orchestration Layer (AI_ARCHITECTURE.md §4) ---

export const LAYOUT_WARNING_CODES = [
  'MULTI_COLUMN_LAYOUT',
  'FONT_QUALITY_LOW',
  'MISSING_PROJECTS_SECTION',
  'TRUNCATED_CONTENT',
  'IMAGE_BASED_PDF_VISION_FALLBACK',
];

export const cvParseLlmOutputSchema = z
  .object({
    isValidCv: z.boolean(),
    rejectionReason: z.string().nullable(),
    layoutWarnings: z.array(z.string()).default([]),
    parsedData: parsedCvDataSchema.nullable(),
  })
  .refine((data) => (data.isValidCv ? data.parsedData !== null : true), {
    message: 'parsedData is required when isValidCv is true',
  });

export const CRITERIA_CODES = ['C1', 'C2', 'C3', 'C4', 'C5'];

export const criterionScoreLlmSchema = z.object({
  code: z.enum(CRITERIA_CODES),
  evidence: z.string().trim().min(5),
  score: z.number().int().min(0).max(5),
  feedback: z.string().trim().min(5),
});

export const rewriteSuggestionLlmSchema = z.object({
  section: z.string().trim().min(1).max(120),
  originalBullet: z.string().trim().min(1).max(800),
  suggestedBullet: z.string().trim().min(1).max(1000),
  placeholdersNote: z.string().trim().max(400).default(''),
});

export const cvAnalyzeLlmOutputSchema = z
  .object({
    cvSummary: z.string().trim().min(20).max(2500),
    jdSummary: z.string().trim().min(20).max(3000),
    criteriaScores: z.array(criterionScoreLlmSchema).length(5),
    matchedSkills: z.array(z.string().trim().min(1)).default([]),
    missingSkills: z.object({
      required: z.array(z.string().trim().min(1)).default([]),
      niceToHave: z.array(z.string().trim().min(1)).default([]),
    }),
    rewriteSuggestions: z.array(rewriteSuggestionLlmSchema).max(5).default([]),
    topHighlights: z.array(z.string().trim().min(5).max(240)).max(3).default([]),
    sixSecondScanTip: z.string().trim().max(500).default(''),
  })
  .refine(
    (data) => {
      const codes = new Set(data.criteriaScores.map((c) => c.code));
      return CRITERIA_CODES.every((code) => codes.has(code));
    },
    { message: 'criteriaScores must contain exactly one entry for each of C1..C5' }
  );
