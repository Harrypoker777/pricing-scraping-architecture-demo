/**
 * Canonical domain enumerations. Kept in sync with the Postgres ENUM types
 * in the (not included) schema migrations — see docs/adr/0001 for why the
 * database is treated as the operational contract between apps/web and
 * apps/worker rather than an implementation detail of either.
 */

export const JOB_STATUSES = [
  'pending',
  'claimed',
  'running',
  'completed',
  'completed_with_errors',
  'failed',
  'cancelled',
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const INPUT_STATUSES = [
  'pending',
  'processing',
  'matched',
  'not_found',
  'ambiguous',
  'failed',
  'needs_review',
] as const;
export type InputStatus = (typeof INPUT_STATUSES)[number];

export const SEARCH_MODES = ['exact', 'similar', 'both'] as const;
export type SearchMode = (typeof SEARCH_MODES)[number];

export const SEARCH_OUTCOME_KINDS = [
  'ok',
  'no_results',
  'blocked',
  'captcha',
  'load_error',
] as const;
export type SearchOutcomeKind = (typeof SEARCH_OUTCOME_KINDS)[number];

/**
 * Deterministic candidate classification, produced by the matcher before
 * the LLM guardrail ever runs. The LLM is only permitted to select among
 * these classes — see llm/case-evaluator.ts.
 */
export const MATCH_TYPES = ['exact', 'variant', 'similar', 'none'] as const;
export type MatchType = (typeof MATCH_TYPES)[number];

export const SEVERITIES = ['debug', 'info', 'warning', 'error', 'critical'] as const;
export type Severity = (typeof SEVERITIES)[number];
