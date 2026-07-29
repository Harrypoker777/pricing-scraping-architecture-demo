import { z } from 'zod';
import { SEARCH_MODES } from '../enums.js';

/**
 * Validated at the API boundary in apps/web AND re-validated in apps/worker
 * before execution — the web is a convenience layer, not a trust boundary.
 */
export const createJobRequestSchema = z.object({
  site_id: z.string().uuid(),
  mode: z.enum(SEARCH_MODES),
  items: z
    .array(
      z.object({
        raw_text: z.string().min(1).max(500),
        brand: z.string().max(120).nullable().optional(),
        reference: z.string().max(120).nullable().optional(),
      }),
    )
    .min(1)
    .max(5000),
});

export type CreateJobRequest = z.infer<typeof createJobRequestSchema>;
