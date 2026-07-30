import type {
  MatchInput,
  ProductCandidate,
  ScrapingInputRow,
  ScrapingJobRow,
} from '@pricing-tool/shared';
import { normalizePrice } from '@pricing-tool/shared/normalize/price';

import {
  FixtureScenario,
  InMemoryStorage,
  OverconfidentDemoLlmClient,
  StorageAuditLogger,
  type DemoSnapshot,
} from '../demo/in-memory-adapters.js';
import { JobRunner } from '../jobs/job-runner.js';
import { LlmCaseEvaluator } from '../llm/case-evaluator.js';
import {
  scoreCandidates,
  type ScoredCandidate,
} from '../matching/deterministic-matcher.js';

export interface NormalizePriceRequest {
  value: string | number;
  taxIncluded: boolean;
  taxRate?: number;
}

/**
 * Object-oriented application facade for the public scraping demo.
 *
 * It exposes safe, credential-free experiments while keeping the production
 * ports-and-adapters boundary intact. The CLI only parses arguments and
 * delegates to this class, so the same workflows are reusable from tests or
 * another UI.
 */
export class PricingScrapingLab {
  rankCandidates(input: MatchInput, candidates: ProductCandidate[]): ScoredCandidate[] {
    return scoreCandidates(input, candidates);
  }

  normalizeComparablePrice(request: NormalizePriceRequest): number {
    return normalizePrice(request);
  }

  async runDemoJob(): Promise<DemoSnapshot> {
    const job: ScrapingJobRow = {
      id: 'job-cli-demo',
      status: 'pending',
      site_id: 'fictional-cli-catalog',
      mode: 'both',
      created_at: '2026-01-01T00:00:00.000Z',
      heartbeat_at: null,
      started_at: null,
    };
    const inputs: ScrapingInputRow[] = [
      {
        id: 'input-exact',
        job_id: job.id,
        status: 'pending',
        raw_text: 'Acme Road Runner 2000',
        brand: 'Acme',
        reference: 'RR-2000',
        fingerprint: 'demo-exact',
      },
      {
        id: 'input-ambiguous',
        job_id: job.id,
        status: 'processing',
        raw_text: 'Nimbus Trail Light',
        brand: 'Nimbus',
        reference: null,
        fingerprint: 'demo-ambiguous',
      },
      {
        id: 'input-missing',
        job_id: job.id,
        status: 'pending',
        raw_text: 'Orion Workshop Stand',
        brand: 'Orion',
        reference: 'OWS-9',
        fingerprint: 'demo-missing',
      },
    ];

    const candidates = new Map<string, ProductCandidate[]>([
      [
        'input-exact',
        [
          makeCandidate({
            title: 'Acme Road Runner 2000',
            brand: 'Acme',
            reference: 'RR 2000',
            price: 129.99,
          }),
        ],
      ],
      [
        'input-ambiguous',
        [
          makeCandidate({
            title: 'Nimbus Trail Light',
            brand: 'Nimbus',
            reference: null,
            price: 54.5,
          }),
          makeCandidate({
            title: 'Nimbus Trail Light Pro',
            brand: 'Nimbus',
            reference: null,
            price: 68,
          }),
        ],
      ],
    ]);

    const storage = new InMemoryStorage(job, inputs);
    const audit = new StorageAuditLogger(storage);
    const scenario = new FixtureScenario(candidates);
    const resolver = new LlmCaseEvaluator(new OverconfidentDemoLlmClient(), audit);
    const runner = new JobRunner(storage, audit, scenario, resolver, 'cli-worker');

    await runner.runNext();
    return storage.snapshot();
  }
}

export function defaultCandidateCatalog(): ProductCandidate[] {
  return [
    makeCandidate({
      title: 'Acme Road Runner 2000',
      brand: 'Acme',
      reference: 'RR 2000',
      price: 129.99,
    }),
    makeCandidate({
      title: 'Acme Road Runner 2100',
      brand: 'Acme',
      reference: 'RR-2100',
      price: 149.99,
    }),
    makeCandidate({
      title: 'Nimbus Trail Light',
      brand: 'Nimbus',
      reference: 'NTL-10',
      price: 54.5,
    }),
  ];
}

function makeCandidate(
  candidate: Pick<ProductCandidate, 'title' | 'brand' | 'reference' | 'price'>,
): ProductCandidate {
  return {
    ...candidate,
    currency: 'USD',
    price_usd: candidate.price,
    in_stock: true,
    url: `https://fictional-cli-catalog.invalid/products/${candidate.title
      .toLowerCase()
      .replace(/\s+/g, '-')}`,
    raw_attributes: {},
  };
}
