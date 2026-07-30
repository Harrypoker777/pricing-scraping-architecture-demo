/**
 * Job runner: claims one job, resumes any interrupted inputs, executes the
 * site scenario for each, and persists results.
 *
 * Resumability matters because this runs as a Cloud Run Job with a hard
 * task timeout — the process can be killed mid-batch. On restart, the same
 * job is reclaimed and `resetProcessingInputs` reopens whatever was left
 * mid-flight, so a resumed run cannot produce duplicate result rows or lose
 * partially completed work.
 */
import type { StorageAdapter, AuditLogger } from '@pricing-tool/shared';
import type { SiteScenario } from '../sites/site-scenario.js';
import { scoreCandidates } from '../matching/deterministic-matcher.js';
import type { CandidateResolver } from '../matching/candidate-resolver.js';

const AMBIGUOUS_CONFIDENCE_BAND: [number, number] = [0.55, 0.85];

export class JobRunner {
  constructor(
    private readonly storage: StorageAdapter,
    private readonly audit: AuditLogger,
    private readonly scenario: SiteScenario,
    private readonly llmGuard: CandidateResolver,
    private readonly workerId: string,
  ) {}

  async runNext(): Promise<boolean> {
    const job = await this.storage.claimNextJob(this.workerId);
    if (!job) return false;

    const ctx = { job_id: job.id, site_id: job.site_id, worker_id: this.workerId };

    const reopened = await this.storage.resetProcessingInputs(job.id);
    if (reopened > 0) {
      await this.audit.log({
        ctx,
        type: 'job_resumed',
        severity: 'info',
        message: `Reopened ${reopened} inputs from an interrupted run.`,
      });
    }

    const moved = await this.storage.transitionJobStatus(job.id, ['pending', 'claimed'], {
      status: 'running',
      started_at: new Date().toISOString(),
    });
    if (!moved) return true; // cancelled between claim and here — nothing to do.

    const inputs = await this.storage.listInputs(job.id);

    for (const inputRow of inputs) {
      // A user-triggered cancellation is observed between inputs rather than
      // only at job start, so a large batch stops promptly instead of
      // finishing every remaining input after cancel is pressed.
      const currentStatus = await this.storage.getJobStatus(job.id);
      if (currentStatus === 'cancelled') break;

      await this.storage.heartbeat(job.id);
      await this.processInput(inputRow, job, ctx);
    }

    await this.storage.transitionJobStatus(job.id, ['running'], {
      status: 'completed',
    });

    return true;
  }

  private async processInput(
    inputRow: {
      id: string;
      raw_text: string;
      brand: string | null;
      reference: string | null;
      fingerprint: string;
    },
    job: { mode: 'exact' | 'similar' | 'both' },
    ctx: { job_id: string; site_id: string; worker_id: string },
  ): Promise<void> {
    const input = {
      id: inputRow.id,
      raw_text: inputRow.raw_text,
      brand: inputRow.brand,
      reference: inputRow.reference,
      fingerprint: inputRow.fingerprint,
    };

    const result = await this.scenario.findCandidates(
      input,
      { mode: job.mode, maxCandidates: 5 },
      ctx,
    );

    if (result.kind !== 'ok') {
      await this.storage.updateInput(inputRow.id, { status: 'not_found' });
      return;
    }

    const scored = scoreCandidates(input, result.candidates);
    const top = scored[0];

    const isAmbiguous =
      top && top.confidence >= AMBIGUOUS_CONFIDENCE_BAND[0] && top.confidence <= AMBIGUOUS_CONFIDENCE_BAND[1];

    const resolved = isAmbiguous ? await this.llmGuard.resolve(input, scored, ctx) : top;

    if (!resolved) {
      await this.storage.updateInput(inputRow.id, { status: 'not_found' });
      return;
    }

    await this.storage.insertResult({
      job_id: ctx.job_id,
      input_id: inputRow.id,
      match_type: resolved.match_type,
      confidence: resolved.confidence,
      candidate: resolved.candidate,
      is_alternative: false,
    });

    await this.storage.updateInput(inputRow.id, {
      status: resolved.match_type === 'none' ? 'needs_review' : 'matched',
    });
  }
}
