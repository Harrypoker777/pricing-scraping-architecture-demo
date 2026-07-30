# pricing-scraping-tool (architecture demo)

Public, sanitized architecture skeleton extracted from a production competitor-price
monitoring platform. This repo shows **how the system is built**, not who it monitors.

No real vendor names, endpoints, selectors, client names, or production data appear
anywhere in this repository. Site adapters use fictional example vendors
(`example-catalog-api`, `example-search-index`) that illustrate two distinct
integration strategies without pointing at any real target.

## What this demonstrates

- A **ports-and-adapters (hexagonal) architecture** that keeps business logic
  (matching, job orchestration, auditing) fully decoupled from concrete
  infrastructure (database, LLM provider, browser automation).
- A **pluggable site-scenario contract** so a new data source is a new adapter,
  never a change to the orchestration core.
- A **deterministic-first, LLM-as-guardrail-only** matching strategy: the model
  can never upgrade a match past what the deterministic evidence supports.
- A **resumable job state machine** with heartbeat-based stall recovery and
  idempotent re-processing.
- An **immutable audit/export ledger**: once a report is generated, later data
  changes cannot silently rewrite what was already delivered to a user.

## Architecture

```text
                         ┌─────────────────────────┐
                         │        apps/web          │
                         │  Next.js — creates jobs,  │
                         │  reads status/results.    │
                         │  Never scrapes directly.  │
                         └────────────┬─────────────┘
                                      │
                                      ▼
                         ┌─────────────────────────┐
                         │   Postgres / Supabase     │
                         │  job queue + immutable     │
                         │  result & audit ledger     │
                         └────────────┬─────────────┘
                                      │
                                      ▼
                         ┌─────────────────────────┐
                         │      apps/worker          │
                         │  claims jobs, runs site    │
                         │  scenarios, matches,       │
                         │  persists results.         │
                         │  Never serves UI.          │
                         └────────────┬─────────────┘
                                      │
                     ┌────────────────┼────────────────┐
                     ▼                                  ▼
        ┌───────────────────────┐         ┌───────────────────────────┐
        │ Deterministic matcher  │         │  LLM disambiguation guard  │
        │ scores candidates on   │────────▶│  only called on ambiguous  │
        │ normalized attributes  │         │  cases; can never upgrade  │
        └───────────────────────┘         │  a match past the          │
                                            │  deterministic ceiling     │
                                            └───────────────────────────┘
```

The web app never scrapes. The worker never serves a UI. The database is the
only contract between them — see `packages/shared` for the types and Zod
schemas both sides import.

## Repository layout

| Path | Responsibility |
| --- | --- |
| `packages/shared` | Zod contracts, domain types, ports (interfaces), normalizers shared by both apps |
| `apps/worker` | Job polling/execution, site scenario adapters, matching, LLM guardrail |
| `apps/web` | Private thin web layer: create jobs, read status/results — no scraping logic |
| `docs/adr` | Architecture decision records explaining *why*, not just *what* |

## Why two example adapters instead of the real ones

The production system integrates against roughly a dozen real e-commerce
platforms, each with its own transport (paginated catalog APIs, search-index
APIs, sitemap crawling, server-rendered HTML). Rather than list them, this
repo keeps exactly two **fictional** adapters that represent the two most
structurally different integration patterns:

- `example-catalog-api`: a vendor that exposes its **entire catalog** through
  a paginated endpoint — the adapter downloads it once per job and resolves
  every input against a local index, instead of one request per item.
- `example-search-index`: a vendor fronted by a hosted search index — the
  adapter queries per item and normalizes the index's native ranking into the
  shared candidate shape.

Every other real adapter in production follows one of these two shapes (or a
browser-rendered variant of the second). Seeing both is enough to evaluate
engineering judgment without exposing which real platforms are targeted.

## Verify locally

```bash
npm install
npm run typecheck
npm test
docker build -t pricing-tool-demo .
```

## Experiment with the CLI

The object-oriented `pricing-scrape-lab` CLI turns the architecture sample
into a credential-free experiment:

```bash
docker build -t pricing-scrape-lab .
docker run --rm pricing-scrape-lab demo
docker run --rm pricing-scrape-lab match \
  --input "Acme Road Runner 2000" --brand Acme --reference RR-2000
docker run --rm pricing-scrape-lab normalize-price \
  --value "1.234,56" --tax-rate 0.16
```

The `demo` command runs the real job orchestrator against in-memory adapters
and exposes the resulting job state, match decisions, and audit ledger. The
matching and price-normalization commands accept user input without contacting
real vendors. See [`docs/CLI_GUIDE.md`](docs/CLI_GUIDE.md) for custom candidate
files, PowerShell examples, and an explanation of each output.

`docker compose up -d` remains available when evaluating the Postgres boundary
used by the storage adapter during local development. The production
composition root, database migrations, target adapters, credentials, and
client-facing web app are intentionally excluded.

## Deployment topology

- **Vercel** hosts the user-facing Next.js control plane. It validates job
  requests and reads status/results; it never performs long-running scraping.
- **Supabase/PostgreSQL** is the durable contract between independently
  deployed processes: queue state, heartbeats, results, and immutable audit
  events.
- **Google Cloud Run Jobs** executes the Dockerized worker with bounded
  concurrency and task timeouts. Heartbeats and idempotent input recovery make
  interrupted batches resumable.
- **LLM provider** sits behind a typed port and is called only for an explicit
  ambiguous confidence band. Schema validation and deterministic ceilings
  prevent model output from becoming an unbounded source of truth.
This public repository is an executable architecture sample, not a live
scraper. Network calls use `.invalid` domains or intentionally throw, ensuring
the demo cannot target a real vendor by accident. See `docs/adr/` for the
reasoning behind its key decisions.
