/**
 * Ports: the only interfaces business modules (matching, job orchestration,
 * auditing) are allowed to depend on. Concrete adapters (Postgres, Supabase,
 * a specific LLM provider) implement these but are never imported directly
 * by business code. See docs/adr/0001-hexagonal-architecture.md.
 */
import type { ZodType } from 'zod';
import type {
  AuditEventRow,
  JobContext,
  ScrapingInputRow,
  ScrapingJobRow,
  ScrapingResultRow,
} from './domain.js';
import type { JobStatus } from './enums.js';

export type NewResultRow = Omit<ScrapingResultRow, 'id'>;
export type NewAuditEventRow = Omit<AuditEventRow, 'id' | 'created_at'>;

export interface StorageAdapter {
  claimNextJob(workerId: string): Promise<ScrapingJobRow | null>;
  heartbeat(jobId: string): Promise<void>;
  getJobStatus(jobId: string): Promise<JobStatus | null>;

  /**
   * Applies `patch` only if the job's current status is in `fromStatuses`
   * (an atomic DB-level transition). Returns false if another actor already
   * moved it — e.g. a user pressing "cancel" mid-run — so the caller can
   * back off instead of overwriting that state.
   */
  transitionJobStatus(
    jobId: string,
    fromStatuses: JobStatus[],
    patch: Partial<ScrapingJobRow>,
  ): Promise<boolean>;

  /** Returns stalled jobs (heartbeat older than `timeoutMinutes`) to the queue. */
  recoverStalledJobs(timeoutMinutes: number): Promise<number>;

  /**
   * Reopens inputs left in 'processing' by an interrupted run and deletes
   * their partial results, so a resumed job never produces duplicate rows.
   */
  resetProcessingInputs(jobId: string): Promise<number>;

  listInputs(jobId: string): Promise<ScrapingInputRow[]>;
  updateInput(inputId: string, patch: Partial<ScrapingInputRow>): Promise<void>;
  insertResult(row: NewResultRow): Promise<string>;
  insertAuditEvent(row: NewAuditEventRow): Promise<void>;
}

export interface AuditLogger {
  log(event: {
    ctx: JobContext;
    type: string;
    severity: string;
    message: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
}

export interface LlmJsonRequest<T> {
  system: string;
  prompt: string;
  schema: ZodType<T>;
  promptVersion: string;
}

export interface LlmJsonResponse<T> {
  data: T;
  model: string;
  latencyMs: number;
  raw: string;
}

export interface LlmClient {
  /**
   * Generates a JSON response validated against `schema`. Throws
   * LlmInvalidResponseError if the response still fails validation after
   * retries, and LlmUnavailableError on provider-level failures.
   */
  generateJson<T>(request: LlmJsonRequest<T>): Promise<LlmJsonResponse<T>>;
}

export class LlmInvalidResponseError extends Error {
  constructor(
    message: string,
    public readonly raw: string,
  ) {
    super(message);
    this.name = 'LlmInvalidResponseError';
  }
}

export class LlmUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LlmUnavailableError';
  }
}
