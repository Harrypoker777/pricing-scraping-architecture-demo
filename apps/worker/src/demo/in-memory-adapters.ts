import type {
  AuditEventRow,
  AuditLogger,
  JobContext,
  LlmClient,
  LlmJsonRequest,
  LlmJsonResponse,
  MatchInput,
  NewAuditEventRow,
  NewResultRow,
  ProductCandidate,
  ScrapingInputRow,
  ScrapingJobRow,
  ScrapingResultRow,
  StorageAdapter,
} from '@pricing-tool/shared';

import type {
  ScenarioSearchOptions,
  ScenarioSearchResult,
  SiteScenario,
} from '../sites/site-scenario.js';

export interface DemoSnapshot {
  job: ScrapingJobRow;
  inputs: ScrapingInputRow[];
  results: ScrapingResultRow[];
  audit: AuditEventRow[];
}

export class InMemoryStorage implements StorageAdapter {
  private readonly results: ScrapingResultRow[] = [];
  private readonly audit: AuditEventRow[] = [];

  constructor(
    private job: ScrapingJobRow,
    private readonly inputs: ScrapingInputRow[],
  ) {}

  async claimNextJob(workerId: string): Promise<ScrapingJobRow | null> {
    void workerId;
    if (this.job.status !== 'pending') return null;
    this.job = {
      ...this.job,
      status: 'claimed',
      heartbeat_at: new Date().toISOString(),
    };
    return { ...this.job };
  }

  async heartbeat(jobId: string): Promise<void> {
    if (this.job.id === jobId) {
      this.job = { ...this.job, heartbeat_at: new Date().toISOString() };
    }
  }

  async getJobStatus(jobId: string): Promise<ScrapingJobRow['status'] | null> {
    return this.job.id === jobId ? this.job.status : null;
  }

  async transitionJobStatus(
    jobId: string,
    fromStatuses: ScrapingJobRow['status'][],
    patch: Partial<ScrapingJobRow>,
  ): Promise<boolean> {
    if (this.job.id !== jobId || !fromStatuses.includes(this.job.status)) {
      return false;
    }
    this.job = { ...this.job, ...patch };
    return true;
  }

  async recoverStalledJobs(timeoutMinutes: number): Promise<number> {
    void timeoutMinutes;
    return 0;
  }

  async resetProcessingInputs(jobId: string): Promise<number> {
    let reopened = 0;
    for (const input of this.inputs) {
      if (input.job_id === jobId && input.status === 'processing') {
        input.status = 'pending';
        reopened += 1;
      }
    }
    return reopened;
  }

  async listInputs(jobId: string): Promise<ScrapingInputRow[]> {
    return this.inputs.filter((input) => input.job_id === jobId);
  }

  async updateInput(inputId: string, patch: Partial<ScrapingInputRow>): Promise<void> {
    const input = this.inputs.find((row) => row.id === inputId);
    if (input) Object.assign(input, patch);
  }

  async insertResult(row: NewResultRow): Promise<string> {
    const id = `result-${this.results.length + 1}`;
    this.results.push({ id, ...row });
    return id;
  }

  async insertAuditEvent(row: NewAuditEventRow): Promise<void> {
    this.audit.push({
      id: `audit-${this.audit.length + 1}`,
      created_at: new Date().toISOString(),
      ...row,
    });
  }

  snapshot(): DemoSnapshot {
    return {
      job: { ...this.job },
      inputs: this.inputs.map((input) => ({ ...input })),
      results: this.results.map((result) => ({
        ...result,
        candidate: { ...result.candidate },
      })),
      audit: this.audit.map((event) => ({
        ...event,
        metadata: event.metadata ? { ...event.metadata } : null,
      })),
    };
  }
}

export class StorageAuditLogger implements AuditLogger {
  constructor(private readonly storage: StorageAdapter) {}

  async log(event: Parameters<AuditLogger['log']>[0]): Promise<void> {
    await this.storage.insertAuditEvent({
      job_id: event.ctx.job_id,
      type: event.type,
      severity: event.severity,
      message: event.message,
      metadata: event.metadata ?? null,
    });
  }
}

export class FixtureScenario implements SiteScenario {
  readonly slug = 'fictional-cli-catalog';
  readonly currency = 'USD';

  constructor(private readonly candidatesByInput: ReadonlyMap<string, ProductCandidate[]>) {}

  async findCandidates(
    input: MatchInput,
    opts: ScenarioSearchOptions,
    ctx: JobContext,
  ): Promise<ScenarioSearchResult> {
    void ctx;
    const candidates = (this.candidatesByInput.get(input.id) ?? []).slice(0, opts.maxCandidates);
    return {
      kind: candidates.length > 0 ? 'ok' : 'no_results',
      candidates,
      query_used: input.raw_text,
      page_url: 'https://fictional-cli-catalog.invalid/search',
      detail: null,
    };
  }
}

/**
 * Predictable local stand-in for an LLM provider. It deliberately proposes
 * an exact match so LlmCaseEvaluator can demonstrate that deterministic
 * evidence still caps the final classification.
 */
export class OverconfidentDemoLlmClient implements LlmClient {
  async generateJson<T>(request: LlmJsonRequest<T>): Promise<LlmJsonResponse<T>> {
    const payload = {
      selected_candidate_index: 0,
      match_type: 'exact',
      confidence: 0.99,
      reasoning: 'The first candidate has the strongest lexical overlap.',
    };
    const data = request.schema.parse(payload);
    return {
      data,
      model: 'local-demo-stub',
      latencyMs: 0,
      raw: JSON.stringify(payload),
    };
  }
}
