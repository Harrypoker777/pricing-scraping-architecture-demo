import { describe, expect, it } from 'vitest';

import {
  PricingScrapingLab,
  defaultCandidateCatalog,
} from '../src/application/pricing-scraping-lab.js';

describe('PricingScrapingLab', () => {
  it('runs a credential-free job and exposes the audit trail', async () => {
    const snapshot = await new PricingScrapingLab().runDemoJob();

    expect(snapshot.job.status).toBe('completed');
    expect(snapshot.inputs.map((input) => input.status)).toEqual([
      'matched',
      'matched',
      'not_found',
    ]);
    expect(snapshot.results.map((result) => result.match_type)).toEqual(['exact', 'similar']);
    expect(snapshot.audit.map((event) => event.type)).toEqual([
      'job_resumed',
      'llm_disambiguation',
      'llm_classification_clamped',
    ]);
  });

  it('keeps deterministic candidate ranking reusable outside the CLI', () => {
    const ranking = new PricingScrapingLab().rankCandidates(
      {
        id: 'test',
        raw_text: 'Acme Road Runner 2000',
        brand: 'Acme',
        reference: 'RR-2000',
        fingerprint: 'test',
      },
      defaultCandidateCatalog(),
    );

    expect(ranking[0]?.match_type).toBe('exact');
    expect(ranking[0]?.confidence).toBe(0.97);
  });

  it('normalizes locale prices through the application facade', () => {
    expect(
      new PricingScrapingLab().normalizeComparablePrice({
        value: '1.234,56',
        taxIncluded: false,
        taxRate: 0.16,
      }),
    ).toBe(1432.09);
  });
});
