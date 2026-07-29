import { describe, expect, it } from 'vitest';

import type { MatchInput, ProductCandidate } from '@pricing-tool/shared';
import { scoreCandidates } from '../src/matching/deterministic-matcher.js';

const input: MatchInput = {
  id: 'input-1',
  raw_text: 'Acme Road Runner 2000',
  brand: 'Acme',
  reference: 'RR-2000',
  fingerprint: 'demo',
};

const candidate: ProductCandidate = {
  title: 'Acme Road Runner 2000',
  brand: 'Acme',
  reference: 'RR 2000',
  price: 129.99,
  currency: 'USD',
  price_usd: 129.99,
  in_stock: true,
  url: 'https://example.invalid/products/rr-2000',
  raw_attributes: {},
};

describe('scoreCandidates', () => {
  it('normalizes references and produces an auditable exact match', () => {
    expect(scoreCandidates(input, [candidate])[0]).toMatchObject({
      match_type: 'exact',
      confidence: 0.97,
    });
  });

  it('does not mark a reference collision across brands as exact', () => {
    expect(scoreCandidates(input, [{ ...candidate, brand: 'Other Brand' }])[0]?.match_type).toBe(
      'variant',
    );
  });
});
