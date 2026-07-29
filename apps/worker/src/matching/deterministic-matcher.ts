/**
 * Deterministic matching: scores candidates against an input using
 * normalized attributes (reference, brand, token overlap) with fixed,
 * auditable rules — no model involved. This produces the classification
 * "ceiling" that the LLM guardrail (llm/case-evaluator.ts) is never allowed
 * to exceed, regardless of how confident the model sounds.
 */
import type { MatchInput, ProductCandidate } from '@pricing-tool/shared';
import type { MatchType } from '@pricing-tool/shared';

export interface ScoredCandidate {
  candidate: ProductCandidate;
  match_type: MatchType;
  confidence: number;
}

export function scoreCandidates(
  input: MatchInput,
  candidates: ProductCandidate[],
): ScoredCandidate[] {
  return candidates
    .map((candidate) => scoreOne(input, candidate))
    .sort((a, b) => b.confidence - a.confidence);
}

function scoreOne(input: MatchInput, candidate: ProductCandidate): ScoredCandidate {
  if (input.reference && candidate.reference) {
    const same = normalizeReference(input.reference) === normalizeReference(candidate.reference);
    if (same) {
      const brandsAgree = !input.brand || !candidate.brand || sameBrand(input.brand, candidate.brand);
      return {
        candidate,
        match_type: brandsAgree ? 'exact' : 'variant',
        confidence: brandsAgree ? 0.97 : 0.7,
      };
    }
  }

  const overlap = tokenOverlap(input.raw_text, candidate.title);
  if (overlap >= 0.6) {
    return { candidate, match_type: 'similar', confidence: 0.4 + overlap * 0.3 };
  }

  return { candidate, match_type: 'none', confidence: overlap * 0.3 };
}

function normalizeReference(ref: string): string {
  return ref.toLowerCase().replace(/[\s\-_.]/g, '');
}

function sameBrand(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function tokenOverlap(a: string, b: string): number {
  const setA = new Set(a.toLowerCase().split(/\s+/).filter(Boolean));
  const setB = new Set(b.toLowerCase().split(/\s+/).filter(Boolean));
  if (setA.size === 0) return 0;
  let hits = 0;
  for (const token of setA) if (setB.has(token)) hits += 1;
  return hits / setA.size;
}
