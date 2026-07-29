# ADR 0002 — LLM as a bounded tie-breaker, never the source of truth

## Context

Some inputs match a candidate unambiguously on reference number and brand —
those never need a model. Others are genuinely ambiguous: multiple
candidates with similar token overlap and no reference to confirm which one
is correct. Calling an LLM for every input would be slow and expensive; not
calling it for ambiguous cases leaves them classified as low-confidence
`similar` matches that a human then has to review one by one.

The risk with calling a model at all is that it can sound confident about a
wrong answer — and if its classification is trusted directly, a single bad
call can silently mislabel a `similar` match as `exact`, which is worse than
not calling the model, because the output looks more trustworthy than it is.

## Decision

1. The deterministic matcher (`matching/deterministic-matcher.ts`) always
   runs first and produces a `match_type` ceiling for every candidate, using
   fixed, auditable rules — no model involved.
2. The LLM is only invoked when the top deterministic score falls inside an
   explicit ambiguous confidence band. Clear matches and clear non-matches
   never reach the model.
3. The model chooses only among candidates the deterministic pass already
   surfaced — it cannot introduce a new one.
4. After the model responds, its proposed `match_type` is reconciled against
   the deterministic ceiling for that specific candidate
   (`llm/case-evaluator.ts`). The model can confirm or downgrade a
   classification; it can never upgrade one past what the deterministic
   evidence supports.
5. Every raw model response, the prompt version used, and whether
   reconciliation clamped the answer are persisted, independent of whether
   the call is later found to be right or wrong.

## Consequences

- A model failure mode (confident wrong answer) degrades to "no worse than
  the deterministic classification," not "silently wrong in the exact
  category," which is the one category downstream reporting treats as safe
  to auto-publish without review.
- Model cost and latency scale with the ambiguous fraction of a batch, not
  its total size.
- Every clamp event is auditable, which turned out to double as a prompt
  quality signal: a rising clamp rate on a given prompt version means the
  prompt needs revision before it means the deterministic rules do.
- The tradeoff is that a genuinely correct model upgrade (a case where the
  model has real signal the deterministic pass could not see) is clamped
  along with the incorrect ones. This was judged acceptable: the cost of an
  auto-published wrong `exact` match outweighs the cost of a correct
  upgrade instead landing in `needs_review`.
