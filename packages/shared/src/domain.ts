import type { InputStatus, JobStatus, MatchType, SearchMode } from './enums.js';

/** A single item the caller wants priced (a SKU, a description, a reference). */
export interface MatchInput {
  id: string;
  raw_text: string;
  brand: string | null;
  reference: string | null;
  fingerprint: string;
}

/** A candidate found on a source site, already normalized to a common shape. */
export interface ProductCandidate {
  title: string;
  brand: string | null;
  reference: string | null;
  price: number;
  currency: string;
  price_usd: number | null;
  in_stock: boolean | null;
  url: string;
  raw_attributes: Record<string, unknown>;
}

export interface JobContext {
  job_id: string;
  site_id: string;
  worker_id: string;
}

export interface ScrapingJobRow {
  id: string;
  status: JobStatus;
  site_id: string;
  mode: SearchMode;
  created_at: string;
  heartbeat_at: string | null;
  started_at: string | null;
}

export interface ScrapingInputRow {
  id: string;
  job_id: string;
  status: InputStatus;
  raw_text: string;
  brand: string | null;
  reference: string | null;
  fingerprint: string;
}

export interface ScrapingResultRow {
  id: string;
  job_id: string;
  input_id: string;
  match_type: MatchType;
  confidence: number;
  candidate: ProductCandidate;
  is_alternative: boolean;
}

export interface AuditEventRow {
  id: string;
  job_id: string;
  type: string;
  severity: string;
  message: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}
