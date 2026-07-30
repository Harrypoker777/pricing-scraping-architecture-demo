# Scraping Lab CLI guide

`pricing-scrape-lab` turns the sanitized architecture sample into a safe,
interactive lab. It never calls a real retailer, does not need credentials, and
only uses fictional `.invalid` URLs.

## What you can test

| Command | Architectural idea under test |
| --- | --- |
| `demo` | Resumable jobs, input status transitions, deterministic matching, audit events, and the LLM classification ceiling |
| `match` | Reference normalization, brand checks, token overlap, confidence ranking, and custom candidate data |
| `normalize-price` | Locale-aware number parsing, tax treatment, and comparable price rounding |

The command layer delegates to the object-oriented `PricingScrapingLab`
application facade. The demo job composes the same `JobRunner` and
`LlmCaseEvaluator` used by the worker with in-memory adapters. This keeps the
experiment isolated while exercising the actual orchestration logic.

## Fastest path: Docker

Build once:

```bash
docker build -t pricing-scrape-lab .
```

Run the complete fictional job:

```bash
docker run --rm pricing-scrape-lab demo
```

Look for these details in the JSON output:

- `input-exact` ends as an `exact` match after reference normalization.
- `input-ambiguous` starts in `processing`, is reopened, and ends as `similar`.
- The local LLM stub proposes `exact` for the ambiguous item, but the audit
  ledger records that the proposal was clamped to the deterministic ceiling.
- `input-missing` ends as `not_found`.

## Rank your own query

The built-in catalog is fictional, so this runs without mounting files:

```bash
docker run --rm pricing-scrape-lab match \
  --input "Acme Road Runner 2000" \
  --brand Acme \
  --reference RR-2000
```

To use a custom catalog, create a JSON array:

```json
[
  {
    "title": "Northstar Workshop Lamp",
    "brand": "Northstar",
    "reference": "NWL-20",
    "price": 45.9,
    "currency": "USD"
  }
]
```

From Bash:

```bash
docker run --rm \
  -v "$PWD/candidates.json:/data/candidates.json:ro" \
  pricing-scrape-lab match \
  --input "Northstar Workshop Lamp" \
  --brand Northstar \
  --reference NWL20 \
  --candidates /data/candidates.json
```

From PowerShell:

```powershell
docker run --rm `
  -v "${PWD}/candidates.json:/data/candidates.json:ro" `
  pricing-scrape-lab match `
  --input "Northstar Workshop Lamp" `
  --brand Northstar `
  --reference NWL20 `
  --candidates /data/candidates.json
```

The file parser requires `title` and numeric `price`. Other candidate fields
are optional and receive safe demo defaults.

## Normalize prices

European-style number with tax added:

```bash
docker run --rm pricing-scrape-lab normalize-price \
  --value "1.234,56" \
  --tax-rate 0.16
```

Already tax-inclusive:

```bash
docker run --rm pricing-scrape-lab normalize-price \
  --value "1,234.56" \
  --tax-included
```

## Run without Docker

```bash
npm install
npm run build
npm run cli -- help
npm run cli -- demo
```

## Scope and safety

This CLI demonstrates the decision boundaries of the public architecture. It
does not contain production selectors, endpoints, credentials, database
migrations, or client data. Custom JSON is processed locally and no network
request is made.
