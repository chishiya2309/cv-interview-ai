import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'Mật khẩu phải có ít nhất 8 ký tự.')
  .max(128, 'Mật khẩu không được vượt quá 128 ký tự.')
  .regex(/[A-Za-z]/, 'Mật khẩu phải chứa ít nhất 1 chữ cái.')
  .regex(/[0-9]/, 'Mật khẩu phải chứa ít nhất 1 chữ số.');

export const emailSchema = z
  .string()
  .trim()
  .email('Địa chỉ email không hợp lệ.')
  .max(254, 'Email quá dài.')
  .transform((val) => val.toLowerCase());

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ tên phải có từ 2 đến 80 ký tự.')
    .max(80, 'Họ tên phải có từ 2 đến 80 ký tự.'),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
  newPassword: passwordSchema,
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Vui lòng nhập mật khẩu để xác nhận xóa tài khoản.'),
});
