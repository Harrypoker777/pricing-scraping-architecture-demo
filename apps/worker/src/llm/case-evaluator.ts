/**
 * LLM disambiguation guard.
 *
 * Design principle: the model is a tie-breaker for cases the deterministic
 * matcher already flagged as ambiguous (several candidates with close
 * scores, or a 'similar' match with no reference to confirm it). It is
 * NEVER the source of truth for whether a match is exact.
 *
 * Concretely: after the model responds, its proposed match_type is clamped
 * to the deterministic ceiling computed for that same candidate. A model
 * cannot upgrade a deterministic 'similar' candidate to 'exact' or
 * 'variant' — it can only choose among candidates the deterministic pass
 * already considered plausible, and downgrade or confirm.
 *
 * Every raw model response is persisted (raw text, prompt version, latency)
 * so a wrong call is auditable after the fact, independent of whether the
 * reconciliation step accepted or clamped it.
 */
import { disambiguationResponseSchema } from '@pricing-tool/shared/schemas/llm';
import type { LlmClient, AuditLogger } from '@pricing-tool/shared';
import type { MatchInput, JobContext } from '@pricing-tool/shared';
import type { MatchType } from '@pricing-tool/shared';
import type { ScoredCandidate } from '../matching/deterministic-matcher.js';
import type { CandidateResolver } from '../matching/candidate-resolver.js';

const MATCH_RANK: Record<MatchType, number> = { none: 0, similar: 1, variant: 2, exact: 3 };

const PROMPT_VERSION = 'disambiguation-v3';

export class LlmCaseEvaluator implements CandidateResolver {
  constructor(
    private readonly llm: LlmClient,
    private readonly audit: AuditLogger,
  ) {}

  async resolve(
    input: MatchInput,
    scored: ScoredCandidate[],
    ctx: JobContext,
  ): Promise<ScoredCandidate | null> {
    const deterministicCeiling = scored[0]?.match_type ?? 'none';

    const response = await this.llm.generateJson({
      system: DISAMBIGUATION_SYSTEM_PROMPT,
      prompt: buildPrompt(input, scored),
      schema: disambiguationResponseSchema,
      promptVersion: PROMPT_VERSION,
    });

    await this.audit.log({
      ctx,
      type: 'llm_disambiguation',
      severity: 'info',
      message: 'LLM disambiguation response received',
      metadata: { raw: response.raw, promptVersion: PROMPT_VERSION },
    });

    const { selected_candidate_index, match_type } = response.data;
    if (selected_candidate_index === null) return null;

    const selected = scored[selected_candidate_index];
    if (!selected) return null;

    // Reconciliation: never trust the model's classification above what the
    // deterministic pass already established for this exact candidate.
    const clampedType =
      MATCH_RANK[match_type] > MATCH_RANK[selected.match_type] ? selected.match_type : match_type;

    if (clampedType !== match_type) {
      await this.audit.log({
        ctx,
        type: 'llm_classification_clamped',
        severity: 'warning',
        message: `Model proposed '${match_type}', clamped to deterministic ceiling '${clampedType}'.`,
      });
    }

    return { ...selected, match_type: clampedType };
  }
}

const DISAMBIGUATION_SYSTEM_PROMPT = `You are choosing between already-ranked product candidates for one
input item. You may only select an index from the provided list or null if none
match. Do not invent products. Justify your choice in under 60 words.`;

function buildPrompt(input: MatchInput, scored: ScoredCandidate[]): string {
  const candidateLines = scored
    .map(
      (s, i) =>
        `${i}. "${s.candidate.title}" brand=${s.candidate.brand ?? '-'} ref=${s.candidate.reference ?? '-'} (deterministic=${s.match_type}, conf=${s.confidence.toFixed(2)})`,
    )
    .join('\n');

  return `Input: "${input.raw_text}" brand=${input.brand ?? '-'} ref=${input.reference ?? '-'}\n\nCandidates:\n${candidateLines}`;
}
