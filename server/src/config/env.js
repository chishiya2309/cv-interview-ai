import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load root `.env` first, then allow `server/.env` to override if present
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@cv-interview.local'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('Admin123456'),
  SEED_ADMIN_NAME: z.string().min(2).default('System Administrator'),
});

export function loadEnv(overrides = {}) {
  const parsed = envSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }
  return parsed.data;
}

export const env =
  process.env.NODE_ENV === 'test'
    ? loadEnv({
        MONGODB_URI: process.env.MONGODB_URI || 'in-memory-test-db',
        JWT_ACCESS_SECRET:
          process.env.JWT_ACCESS_SECRET || 'test_jwt_access_secret_at_least_32_chars',
      })
    : loadEnv();
