import { z } from 'zod';
import { MATCH_TYPES } from '../enums.js';

/**
 * The LLM is asked to choose ONLY among the candidates the deterministic
 * matcher already surfaced, and to classify at or below the deterministic
 * ceiling passed in the prompt. This schema captures its answer shape; the
 * ceiling enforcement itself happens in apps/worker/src/llm/case-evaluator.ts
 * — never trust the model to self-limit, always reconcile after the fact.
 */
export const disambiguationResponseSchema = z.object({
  selected_candidate_index: z.number().int().min(0).nullable(),
  match_type: z.enum(MATCH_TYPES),
  confidence: z.number().min(0).max(1),
  reasoning: z.string().max(400),
});

export type DisambiguationResponse = z.infer<typeof disambiguationResponseSchema>;
