import type { JobContext, MatchInput } from '@pricing-tool/shared';
import type { ScoredCandidate } from './deterministic-matcher.js';

/**
 * Port used by the job runner when deterministic evidence is ambiguous.
 * The production adapter can call an LLM; the CLI can inject a local,
 * deterministic implementation without changing orchestration code.
 */
export interface CandidateResolver {
  resolve(
    input: MatchInput,
    scored: ScoredCandidate[],
    ctx: JobContext,
  ): Promise<ScoredCandidate | null>;
}
