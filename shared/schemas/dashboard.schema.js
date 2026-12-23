import { z } from 'zod';
import { objectIdSchema } from './common.schema.js';

export const dashboardOverviewQuerySchema = z.object({
  workspaceId: z
    .union([objectIdSchema, z.literal('')])
    .optional()
    .transform((v) => (v ? v : undefined)),
  includePartial: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .default(false)
    .transform((v) => v === true || v === 'true'),
});
