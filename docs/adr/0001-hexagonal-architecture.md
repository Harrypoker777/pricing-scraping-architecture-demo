# ADR 0001 — Ports and adapters, database as the contract

## Context

The system needs to integrate roughly a dozen structurally different data
sources (paginated catalog APIs, hosted search indexes, sitemap crawling,
server-rendered HTML), run on two separately deployable processes (a web
app that must stay responsive, and a worker that runs long batch jobs), and
survive a worker process being killed mid-job by its host platform's task
timeout.

## Decision

Business logic (job orchestration, matching, auditing) depends only on
interfaces defined in `packages/shared/src/ports.ts` — `StorageAdapter`,
`AuditLogger`, `LlmClient` — never on a concrete SDK. Concrete
implementations (Postgres, Supabase, a specific LLM provider) live behind
those interfaces and are swapped via configuration, not code changes.

The web app never scrapes and the worker never serves UI. The only contract
between them is the database: job rows, input rows, result rows. Adding a
new data source means adding a new `SiteScenario` implementation and
registering it — it never requires touching the job runner, the matcher, or
the web app.

## Consequences

- New source integrations are additive. The blast radius of a broken
  adapter is one `SiteScenario`, not the pipeline.
- The same business logic runs unchanged against a local Postgres in
  Docker Compose during development and against the managed database in
  production — swapping `StorageAdapter` implementations is the only
  difference.
- Tests for matching and job orchestration run against in-memory fakes of
  the ports, with no network or database required.
- The cost is indirection: every new capability needs a port method added
  before an adapter can use it. Acceptable here because the number of
  adapters (a dozen+ site scenarios, two storage backends) outweighs the
  cost of the extra interface layer.
