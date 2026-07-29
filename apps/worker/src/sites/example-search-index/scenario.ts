/**
 * Example adapter — "hosted search index" integration pattern.
 *
 * Fictional vendor. Represents sources fronted by a third-party search
 * service (the kind many storefronts use for on-site search): one query per
 * input, ranked results returned directly by the index, no local catalog to
 * maintain. This is the opposite tradeoff from example-catalog-api — cheap
 * per query, but the batch cost scales linearly with input count, so this
 * path is the one worth making "live" (single-item, low-latency) rather
 * than the full-catalog path.
 *
 * All endpoint/auth details below are placeholders, not the real integration.
 */
import type { JobContext, MatchInput, ProductCandidate } from '@pricing-tool/shared';
import { normalizePrice } from '@pricing-tool/shared/normalize/price';
import type { SiteScenario, ScenarioSearchOptions, ScenarioSearchResult } from '../site-scenario.js';

interface IndexHit {
  title: string;
  brand: string | null;
  reference: string | null;
  price: number;
  inStock: boolean;
  url: string;
}

export class ExampleSearchIndexScenario implements SiteScenario {
  readonly slug = 'example-search-index';
  readonly currency = 'USD';

  async findCandidates(
    input: MatchInput,
    opts: ScenarioSearchOptions,
    ctx: JobContext,
  ): Promise<ScenarioSearchResult> {
    void ctx;

    let hits: IndexHit[];
    try {
      hits = await this.queryIndex(input.raw_text, opts.maxCandidates);
    } catch {
      return {
        kind: 'load_error',
        candidates: [],
        query_used: input.raw_text,
        page_url: 'https://example-search-vendor.invalid/search',
        detail: 'Search index request failed.',
      };
    }

    return {
      kind: hits.length > 0 ? 'ok' : 'no_results',
      candidates: hits.map((hit) => this.toCandidate(hit)),
      query_used: input.raw_text,
      page_url: 'https://example-search-vendor.invalid/search',
      detail: null,
    };
  }

  /** Placeholder network call — real endpoint/auth intentionally omitted. */
  private async queryIndex(_query: string, _limit: number): Promise<IndexHit[]> {
    throw new Error('Not implemented in the public architecture demo.');
  }

  private toCandidate(hit: IndexHit): ProductCandidate {
    return {
      title: hit.title,
      brand: hit.brand,
      reference: hit.reference,
      price: normalizePrice({ value: hit.price, taxIncluded: true }),
      currency: this.currency,
      price_usd: null,
      in_stock: hit.inStock,
      url: hit.url,
      raw_attributes: {},
    };
  }
}
