/**
 * Example adapter — "full catalog download" integration pattern.
 *
 * Fictional vendor. Represents sources that expose their entire catalog
 * through a paginated endpoint rather than a per-query search. For these,
 * querying once per input (as example-search-index does) would mean one
 * request per line item in a job — for a batch of a few thousand items that
 * is prohibitively slow and trips rate limits.
 *
 * Instead: download the full catalog once per job, build a local index keyed
 * by normalized reference + brand/type tokens, and resolve every input
 * against that in-memory index. This turns an O(n) request pattern into a
 * handful of paginated requests regardless of batch size.
 *
 * All endpoint paths, field names, and response shapes below are
 * illustrative placeholders, not the real integration.
 */
import type { JobContext, MatchInput, ProductCandidate } from '@pricing-tool/shared';
import { normalizePrice } from '@pricing-tool/shared/normalize/price';
import type { SiteScenario, ScenarioSearchOptions, ScenarioSearchResult } from '../site-scenario.js';

interface CatalogEntry {
  title: string;
  brand: string;
  reference: string;
  price: number;
  taxRate: number;
  url: string;
}

export class ExampleCatalogApiScenario implements SiteScenario {
  readonly slug = 'example-catalog-api';
  readonly currency = 'USD';

  private index: Map<string, CatalogEntry> | null = null;

  private async ensureIndexLoaded(): Promise<Map<string, CatalogEntry>> {
    if (this.index) return this.index;

    const index = new Map<string, CatalogEntry>();
    let page = 1;
    let totalPages = 1;

    do {
      const response = await this.fetchCatalogPage(page);
      for (const entry of response.entries) {
        index.set(this.indexKey(entry), entry);
      }
      totalPages = response.totalPages;
      page += 1;
    } while (page <= totalPages);

    this.index = index;
    return index;
  }

  private indexKey(entry: CatalogEntry): string {
    return `${entry.brand}::${entry.reference}`.toLowerCase();
  }

  /** Placeholder network call — real endpoint/auth intentionally omitted. */
  private async fetchCatalogPage(
    page: number,
  ): Promise<{ entries: CatalogEntry[]; totalPages: number }> {
    void page;
    throw new Error('Not implemented in the public architecture demo.');
  }

  async findCandidates(
    input: MatchInput,
    opts: ScenarioSearchOptions,
    ctx: JobContext,
  ): Promise<ScenarioSearchResult> {
    void ctx;
    const index = await this.ensureIndexLoaded();

    const key = `${input.brand ?? ''}::${input.reference ?? ''}`.toLowerCase();
    const direct = index.get(key);

    const candidates: ProductCandidate[] = [];
    if (direct) {
      candidates.push(this.toCandidate(direct));
    } else if (opts.mode !== 'exact') {
      candidates.push(...this.fuzzyLookup(index, input, opts.maxCandidates));
    }

    return {
      kind: candidates.length > 0 ? 'ok' : 'no_results',
      candidates,
      query_used: key,
      page_url: 'https://example-vendor.invalid/catalog',
      detail: null,
    };
  }

  private fuzzyLookup(
    index: Map<string, CatalogEntry>,
    input: MatchInput,
    limit: number,
  ): ProductCandidate[] {
    const tokens = input.raw_text.toLowerCase().split(/\s+/).filter(Boolean);
    const scored: Array<{ entry: CatalogEntry; hits: number }> = [];

    for (const entry of index.values()) {
      const haystack = `${entry.brand} ${entry.title}`.toLowerCase();
      const hits = tokens.filter((t) => haystack.includes(t)).length;
      if (hits > 0) scored.push({ entry, hits });
    }

    return scored
      .sort((a, b) => b.hits - a.hits)
      .slice(0, limit)
      .map((s) => this.toCandidate(s.entry));
  }

  private toCandidate(entry: CatalogEntry): ProductCandidate {
    return {
      title: entry.title,
      brand: entry.brand,
      reference: entry.reference,
      price: normalizePrice({ value: entry.price, taxIncluded: false, taxRate: entry.taxRate }),
      currency: this.currency,
      price_usd: null,
      in_stock: null,
      url: entry.url,
      raw_attributes: {},
    };
  }
}
