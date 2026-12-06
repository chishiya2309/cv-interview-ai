import { z } from 'zod';
import { targetLevelSchema } from './common.schema.js';

export const createWorkspaceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Tên Workspace phải có từ 3 đến 100 ký tự.')
    .max(100, 'Tên Workspace phải có từ 3 đến 100 ký tự.'),
  targetLevel: targetLevelSchema,
  jdText: z
    .string()
    .trim()
    .min(100, 'Nội dung JD phải có ít nhất 100 ký tự.')
    .max(15000, 'Nội dung JD không được vượt quá 15.000 ký tự.'),
});

export const updateWorkspaceSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Tên Workspace phải có từ 3 đến 100 ký tự.')
      .max(100, 'Tên Workspace phải có từ 3 đến 100 ký tự.')
      .optional(),
    targetLevel: targetLevelSchema.optional(),
    jdText: z
      .string()
      .trim()
      .min(100, 'Nội dung JD phải có ít nhất 100 ký tự.')
      .max(15000, 'Nội dung JD không được vượt quá 15.000 ký tự.')
      .optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.targetLevel !== undefined ||
      data.jdText !== undefined,
    { message: 'Vui lòng cung cấp ít nhất một trường cần cập nhật.' }
  );

export const cloneWorkspaceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Tên Workspace phải có từ 3 đến 100 ký tự.')
    .max(100, 'Tên Workspace phải có từ 3 đến 100 ký tự.')
    .optional(),
  targetLevel: targetLevelSchema.optional(),
  jdText: z
    .string()
    .trim()
    .min(100, 'Nội dung JD phải có ít nhất 100 ký tự.')
    .max(15000, 'Nội dung JD không được vượt quá 15.000 ký tự.')
    .optional(),
});
