# Integration Gateway

A platform that ingests work items from external partner systems, processes them asynchronously, and returns a generated PDF report. Built with Node.js · Express · TypeScript · PostgreSQL · Redis · BullMQ · React.

---

## Table of Contents

1. [Setup](#setup)
2. [API Contract](#api-contract)
3. [Idempotency Design](#idempotency-design)
4. [Webhook Retry Design](#webhook-retry-design)
5. [Security Model](#security-model)
6. [Testing](#testing)
7. [What I'd Do With More Time](#what-id-do-with-more-time)

---

## Setup

### Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 20+ |
| Redis | 7+ (local or cloud) |
| PostgreSQL | 15+ (local or Neon/cloud) |

### 1. Clone and install

```bash
cd apps/api && npm install
cd ../web && npm install
```

### 2. Configure environment

Create `apps/api/.env`:

```env
NODE_ENV=development
PORT=3000

DATABASE_URL=postgresql://<user>:<password>@<host>.neon.tech/<dbname>?sslmode=require&channel_binding=require

REDIS_URL=redis://localhost:6379

WEBHOOK_SECRET_ENCRYPTION_KEY=<64 hex chars — 32 random bytes>

ADMIN_API_KEY=igs_admin_<40 hex chars>

STORAGE_PATH=./storage
MAX_FILE_SIZE_BYTES=10485760
MAX_TOTAL_SIZE_BYTES=52428800
MAX_FILES_PER_JOB=10

DOWNLOAD_TOKEN_TTL_SECONDS=3600

CORS_ORIGIN=http://localhost:5173
```

Create `apps/web/.env`:

```env
VITE_API_URL=
VITE_ADMIN_KEY=<same value as ADMIN_API_KEY>
```

> **Required**: `DATABASE_URL` must point to a [Neon](https://neon.tech) PostgreSQL database. Include `sslmode=require` in the connection string — the API detects this automatically and enables SSL.

### 3. Run

```bash
# Terminal 1 — API (auto-migrates DB on first start)
cd apps/api && npm run dev

# Terminal 2 — Web dashboard
cd apps/web && npm run dev
```

- API: **http://localhost:3000**
- Admin dashboard: **http://localhost:5173**
- Partner console: **http://localhost:5173/console**

### 4. Run tests

```bash
cd apps/api && npm test
# with coverage:
npm run test:coverage
```

---

## API Contract

### Authentication

| Surface | Header | Value |
|---------|--------|-------|
| Partner API (`/v1/*`) | `X-API-Key` | Partner API key (issued at partner creation) |
| Admin API (`/internal/*`) | `X-Admin-Key` | `ADMIN_API_KEY` from env |

---

### `POST /v1/jobs` — Submit a job

**Request** — `multipart/form-data`

| Field | Type | Description |
|-------|------|-------------|
| `metadata` | string (JSON) | Arbitrary key/value pairs |
| `files` | file (one or more) | PDF, PNG, JPEG, CSV, XLSX. Max 25 MB each, 50 MB total |

**Required header**: `Idempotency-Key: <opaque string>`

**Response `202 Accepted`**

```json
{
  "jobId": "uuid",
  "status": "PENDING",
  "createdAt": "2024-01-01T00:00:00.000Z",
  "idempotent": false
}
```

Duplicate key returns `200` with `"idempotent": true` — no duplicate is created.

**Error shape** (all errors, so client code can branch on `code`):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable description",
    "details": [{ "field": "metadata.source", "message": "Required" }]
  }
}
```

Common codes: `UNAUTHORIZED`, `VALIDATION_ERROR`, `FILE_TOO_LARGE`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_FILE_TYPE`, `RATE_LIMITED`.

---

### `GET /v1/jobs` — List jobs

Query params: `status`, `page` (default 1), `limit` (default 20).

---

### `GET /v1/jobs/:id` — Job detail

Returns full detail including a fresh signed download URL (if completed). Each call issues a new single-use token (TTL: 1 hour).

```json
{
  "jobId": "uuid",
  "status": "COMPLETED",
  "metadata": {},
  "attachments": [{ "id": "uuid", "originalName": "file.pdf", "mimeType": "application/pdf", "sizeBytes": 204800 }],
  "report": { "downloadUrl": "/v1/reports/dl/<token>", "expiresAt": "..." },
  "errorMessage": null,
  "createdAt": "...",
  "completedAt": "..."
}
```

---

### `POST /v1/jobs/:id/retry-webhook` — Re-trigger webhook

Re-sends the `job.completed` webhook for a completed job. Returns `202 Accepted`.

---

### `GET /v1/reports/dl/:token` — Download report

Single-use, expiring download. Returns `application/pdf`.

---

### Webhook payload

```json
{
  "id": "delivery-uuid",
  "event": "job.completed",
  "created_at": "2024-01-01T00:00:00.000Z",
  "data": {
    "job_id": "uuid",
    "partner_id": "uuid",
    "status": "completed",
    "metadata": {},
    "report_url": "https://api.example.com/v1/reports/dl/<token>",
    "report_expires_at": "2024-01-01T01:00:00.000Z"
  }
}
```

**Verification headers**:

| Header | Description |
|--------|-------------|
| `X-Signature` | `sha256=<hmac>` of `${timestamp}.${rawBody}` using the partner's per-account secret |
| `X-Timestamp` | Unix timestamp (seconds) |
| `X-Delivery-Id` | Stable delivery UUID — use for idempotency |
| `X-Attempt` | Attempt number (1-indexed) |

**Verification (Node.js)**:

```js
const crypto = require('crypto');
function verifyWebhook(rawBody, headers, secret) {
  const expected = crypto.createHmac('sha256', secret)
    .update(`${headers['x-timestamp']}.${rawBody}`)
    .digest('hex');
  const received = headers['x-signature'].replace('sha256=', '');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}
```

---

## Idempotency Design

**Goal**: a partner retrying `POST /v1/jobs` after a network blip must not create a duplicate job.

**Mechanism**:

1. Partner supplies an `Idempotency-Key` header (any opaque string — typically a UUID they generate once per logical submission).
2. `(partner_id, idempotency_key)` is stored in the `jobs` table under a `UNIQUE` constraint.
3. On every `POST /v1/jobs`:
   - **Fast path** — look up `(partner_id, idempotency_key)`. If found, return the existing job with `"idempotent": true`. No files are stored, no job is queued.
   - **Slow path** — insert new job. If two concurrent requests both pass the lookup and race to insert, the second hits the unique constraint (PostgreSQL `23505`). We catch it, re-read the winner's row, and return it as an idempotent response.
4. Files uploaded with a duplicate key are discarded immediately.

**Partner guidance**: generate one key per logical submission attempt group. On retry, reuse the same key. Once you receive `202` or `200 + "idempotent": true`, stop retrying.

---

## Webhook Retry Design

**Goal**: at-least-once delivery, clear give-up policy, partner-side double-processing prevention.

**Retry schedule** — exponential backoff, base 1 minute:

| Attempt | Approx delay after previous |
|---------|----------------------------|
| 1 | Immediate |
| 2 | 1 min |
| 3 | 2 min |
| 4 | 4 min |
| 5 | 8 min |
| 6 (final) | 16 min |

After 6 failures the delivery is marked **EXHAUSTED** (dead-letter). No further automatic retries. Partners or operators can manually re-trigger via `POST /v1/jobs/:id/retry-webhook`.

**Terminal state guard**: if the worker sees a delivery already in `DELIVERED` or `EXHAUSTED` state (possible from a manual requeue or BullMQ duplicate fire), it exits immediately without making an HTTP call. This prevents double-delivery even under at-least-once execution.

**Partner double-processing prevention**: every webhook includes a stable `X-Delivery-Id`. Partners should treat it as an idempotency key:

```js
if (await alreadyProcessed(req.headers['x-delivery-id'])) {
  return res.sendStatus(200); // ACK without re-processing
}
await process(req.body);
await markProcessed(req.headers['x-delivery-id']);
```

---

## Security Model

| Concern | Approach |
|---------|----------|
| Partner auth | Bcrypt-hashed API keys; only a short prefix stored in plaintext for O(1) partner lookup |
| Admin auth | Static API key compared in constant time |
| Webhook signing | HMAC-SHA256 with a per-partner secret encrypted at rest (AES-256-GCM) |
| Report access | Single-use expiring download tokens — SHA-256 hash stored, raw token issued once and consumed on first download |
| File storage | Files stored on local disk under `STORAGE_PATH`; no public URLs, all access proxied through the token endpoint |
| Rate limiting | 100 requests/min per partner (Redis sliding window) |

---

## Testing

```bash
cd apps/api && npm test
```

### Test coverage

`src/modules/webhooks/__tests__/webhooks.service.test.ts` — Jest + nock (HTTP interception), repository and crypto layers mocked:

| Test | What it validates |
|------|-------------------|
| 200 → DELIVERED | Happy-path delivery |
| 204 → DELIVERED | Any 2xx is a success |
| 500 → FAILED + throws | BullMQ sees the throw and schedules next retry |
| Non-last attempt → nextAttemptAt set | Backoff timestamp written to DB |
| Last attempt (6) → nextAttemptAt null | No further retry scheduled |
| Already DELIVERED → no HTTP call | Terminal state guard |
| Already EXHAUSTED → no HTTP call | Terminal state guard |
| No webhook URL → instant DELIVERED | Partners without a URL don't consume retry slots |
| Signature headers present | `X-Signature`, `X-Timestamp`, `X-Delivery-Id`, `X-Attempt` all sent |

### Manual retry/backoff testing

1. Run a webhook sink that returns 500 (e.g. `npx http-echo-server 4000`).
2. Create a partner with `webhookUrl: http://localhost:4000`.
3. Submit a job and watch the worker log attempts with increasing delays.
4. Switch the sink to return 200 — the next attempt succeeds and marks `DELIVERED`.

---

## What I'd Do With More Time

**Observability**
- Attach `jobId`, `partnerId`, `traceId` to every log line via AsyncLocalStorage for full request-lifecycle correlation.
- Expose `GET /internal/jobs/:id/webhook-deliveries` so the dashboard shows the full delivery history (attempts, response codes, timestamps).
- Admin view for EXHAUSTED (dead-lettered) deliveries with a one-click retry button.

**Storage**
- Replace local-disk storage with S3-compatible object storage (AWS S3 / Cloudflare R2). Use pre-signed URLs instead of the proxy-download approach to offload bandwidth from the API.
- Per-partner server-side encryption (SSE-KMS) for attachments at rest.

**PDF reports**
- Embed the first page of each attachment as a thumbnail in the report.
- Add a cover page with partner branding and submission reference number.

**Auth**
- API key rotation: new key goes live immediately, old key stays valid for a grace period.
- Short-lived JWTs for the partner console instead of long-lived API keys held in the browser.
- Webhook secret rotation endpoint.

**Reliability**
- Graceful drain on SIGTERM: stop accepting new submissions, wait for in-flight workers to finish.
- Distributed lock (Redis `SET NX`) around the idempotency check + insert to eliminate the optimistic-concurrency fallback race.
- Per-partner configurable rate limits stored in DB.

**Testing**
- Integration test suite against a real Postgres + Redis via Docker Compose.
- Contract tests for the webhook payload shape (Pact or similar).
- Load tests to find the BullMQ/Redis throughput ceiling.
