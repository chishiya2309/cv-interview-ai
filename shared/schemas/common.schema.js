import { z } from 'zod';

export const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const objectIdSchema = z
  .string()
  .regex(OBJECT_ID_REGEX, 'ID không đúng định dạng ObjectId hợp lệ.');

export const TARGET_LEVELS = ['Intern', 'Fresher', 'Junior'];
export const targetLevelSchema = z.enum(TARGET_LEVELS, {
  errorMap: () => ({ message: 'Cấp độ mục tiêu phải là Intern, Fresher hoặc Junior.' }),
});

export const ROLE_CATEGORIES = ['Backend', 'Frontend', 'Fullstack', 'Mobile', 'QA'];
export const roleCategorySchema = z.enum(ROLE_CATEGORIES);
