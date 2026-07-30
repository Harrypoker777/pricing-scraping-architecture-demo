#!/usr/bin/env node
import { readFile } from 'node:fs/promises';

import type { MatchInput, ProductCandidate } from '@pricing-tool/shared';

import {
  PricingScrapingLab,
  defaultCandidateCatalog,
} from './application/pricing-scraping-lab.js';

type CommandResult = object | string;

export class ScrapingLabCli {
  constructor(
    private readonly application = new PricingScrapingLab(),
    private readonly write: (message: string) => void = console.log,
    private readonly writeError: (message: string) => void = console.error,
  ) {}

  async run(argv: string[]): Promise<number> {
    const [command = 'help', ...tokens] = argv;
    try {
      const result = await this.execute(command, parseOptions(tokens));
      if (typeof result === 'string') {
        this.write(result);
      } else {
        this.write(JSON.stringify(result, null, 2));
      }
      return 0;
    } catch (error) {
      this.writeError(error instanceof Error ? error.message : String(error));
      this.writeError('Run "pricing-scrape-lab help" for usage.');
      return 2;
    }
  }

  private async execute(command: string, options: CliOptions): Promise<CommandResult> {
    switch (command) {
      case 'demo':
        return this.application.runDemoJob();
      case 'match':
        return this.match(options);
      case 'normalize-price':
        return this.normalizePrice(options);
      case 'help':
      case '--help':
      case '-h':
        return HELP;
      default:
        throw new Error(`Unknown command: ${command}`);
    }
  }

  private async match(options: CliOptions): Promise<CommandResult> {
    const rawText = requireOption(options, 'input');
    const candidates = options.candidates
      ? await readCandidates(options.candidates)
      : defaultCandidateCatalog();
    const input: MatchInput = {
      id: 'cli-input',
      raw_text: rawText,
      brand: options.brand ?? null,
      reference: options.reference ?? null,
      fingerprint: 'cli-input',
    };
    return {
      input,
      candidates_source: options.candidates ?? 'built-in fictional catalog',
      ranking: this.application.rankCandidates(input, candidates),
    };
  }

  private normalizePrice(options: CliOptions): CommandResult {
    const value = requireOption(options, 'value');
    const taxRate = options['tax-rate'] ? Number(options['tax-rate']) : undefined;
    if (taxRate !== undefined && !Number.isFinite(taxRate)) {
      throw new Error('--tax-rate must be a number, for example 0.16.');
    }
    const normalizedPrice = this.application.normalizeComparablePrice({
      value,
      taxIncluded: options['tax-included'] === 'true',
      taxRate,
    });
    if (!Number.isFinite(normalizedPrice)) {
      throw new Error('--value must contain a valid locale-formatted number.');
    }
    return {
      input: {
        value,
        tax_included: options['tax-included'] === 'true',
        tax_rate: taxRate ?? null,
      },
      normalized_price: normalizedPrice,
    };
  }
}

interface CliOptions {
  [key: string]: string | undefined;
}

function parseOptions(tokens: string[]): CliOptions {
  const options: CliOptions = {};
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token?.startsWith('--')) {
      throw new Error(`Expected an option but received: ${token ?? ''}`);
    }
    const key = token.slice(2);
    const next = tokens[index + 1];
    if (!next || next.startsWith('--')) {
      options[key] = 'true';
    } else {
      options[key] = next;
      index += 1;
    }
  }
  return options;
}

function requireOption(options: CliOptions, name: string): string {
  const value = options[name];
  if (!value) throw new Error(`Missing required option: --${name}`);
  return value;
}

async function readCandidates(path: string): Promise<ProductCandidate[]> {
  const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new Error('Candidate file must contain a JSON array.');
  }
  return parsed.map((value, index) => parseCandidate(value, index));
}

function parseCandidate(value: unknown, index: number): ProductCandidate {
  if (!value || typeof value !== 'object') {
    throw new Error(`Candidate ${index} must be an object.`);
  }
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.title !== 'string' || typeof candidate.price !== 'number') {
    throw new Error(`Candidate ${index} requires string "title" and numeric "price".`);
  }
  return {
    title: candidate.title,
    brand: typeof candidate.brand === 'string' ? candidate.brand : null,
    reference: typeof candidate.reference === 'string' ? candidate.reference : null,
    price: candidate.price,
    currency: typeof candidate.currency === 'string' ? candidate.currency : 'USD',
    price_usd: typeof candidate.price_usd === 'number' ? candidate.price_usd : null,
    in_stock: typeof candidate.in_stock === 'boolean' ? candidate.in_stock : null,
    url:
      typeof candidate.url === 'string'
        ? candidate.url
        : `https://candidate-${index}.invalid/product`,
    raw_attributes:
      candidate.raw_attributes && typeof candidate.raw_attributes === 'object'
        ? (candidate.raw_attributes as Record<string, unknown>)
        : {},
  };
}

const HELP = `pricing-scrape-lab — safe experiments for the scraping architecture demo

Commands:
  demo
      Run a complete fictional job in memory. Shows resume recovery, exact and
      similar matching, a missing item, and an LLM proposal being clamped.

  match --input TEXT [--brand TEXT] [--reference TEXT] [--candidates FILE]
      Rank a product against the built-in fictional catalog or a JSON file.

  normalize-price --value VALUE [--tax-rate DECIMAL] [--tax-included]
      Normalize locale-formatted prices and optionally add tax.

Examples:
  pricing-scrape-lab demo
  pricing-scrape-lab match --input "Acme Road Runner 2000" --brand Acme --reference RR-2000
  pricing-scrape-lab normalize-price --value "1.234,56" --tax-rate 0.16
`;

if (process.argv[1]?.endsWith('cli.js')) {
  const exitCode = await new ScrapingLabCli().run(process.argv.slice(2));
  process.exitCode = exitCode;
}
