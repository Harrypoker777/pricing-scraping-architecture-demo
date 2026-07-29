/**
 * Site scenario contract.
 *
 * A scenario encapsulates everything specific to one data source: transport
 * (network API vs browser rendering), query construction, extraction, and
 * currency/attribute normalization. The generic pipeline (job-runner) only
 * ever talks to this interface — the shared matcher scores whatever
 * candidates come back, without knowing which source produced them.
 *
 * To add a new source:
 *   1. Create `apps/worker/src/sites/<slug>/scenario.ts` implementing `SiteScenario`.
 *   2. Register it in `registry.ts`.
 *   3. Seed its config row (rate limits, endpoint config, credentials ref) in the DB.
 *
 * No scenario is ever called directly by name from orchestration code —
 * new sources are additive, not a change to the pipeline.
 */
import type { JobContext, MatchInput, ProductCandidate } from '@pricing-tool/shared';
import type { SearchMode, SearchOutcomeKind } from '@pricing-tool/shared';

export interface ScenarioSearchOptions {
  mode: SearchMode;
  maxCandidates: number;
}

export interface ScenarioSearchResult {
  kind: SearchOutcomeKind;
  /** Already-normalized candidates; the matcher assigns scores, not the scenario. */
  candidates: ProductCandidate[];
  query_used: string;
  page_url: string;
  detail: string | null;
}

export interface SiteScenario {
  readonly slug: string;
  readonly currency: string;

  /**
   * Finds candidates for one input. Never throws for business-level outcomes
   * (no results, blocked, captcha) — those are classified in `kind` so the
   * job can keep processing the rest of the batch. May throw for genuine
   * infrastructure failures (network down) so the runner can audit and retry.
   */
  findCandidates(
    input: MatchInput,
    opts: ScenarioSearchOptions,
    ctx: JobContext,
  ): Promise<ScenarioSearchResult>;

  /** Releases scenario resources (e.g. a browser context) at job end. */
  dispose?(): Promise<void>;
}
