# OpsGate MCP

[![CI](https://github.com/LogiSynthArchitect/opsgate-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/LogiSynthArchitect/opsgate-mcp/actions/workflows/ci.yml)

A safe operations layer for connecting AI assistants to service-business workflows (customers, bookings, invoices, and refunds), built with TypeScript, Cloudflare Workers, Supabase PostgreSQL, and a React dashboard.

- **Live Demo:** [https://opsgate-mcp.pages.dev](https://opsgate-mcp.pages.dev)
- **License:** MIT (`LICENSE`)
- **Demo Scope:** Uses synthetic `demo-tenant` data only. No real customer records, no live payment processing, and no private credentials.

## Live Dashboard Preview

![OpsGate Approvals Queue](docs/assets/screenshots/approvals-dashboard.png)

*Approvals queue showing paused high-risk actions (refunds, large invoices, booking cancellations, and customer deletes) waiting for human sign-off.*

![OpsGate Eval Scorecard](docs/assets/screenshots/eval-scorecard.png)

*Deterministic security eval scorecard verifying policy enforcement, redaction, and zero bypasses (public demo shows the seeded 23-scenario baseline; the current suite in this repo runs 24 scenarios).*

## Why This Exists

Giving an AI assistant direct access to business tools is risky. One unapproved refund, an accidental customer deletion, or a split-invoice workaround can cost real money and break customer trust.

OpsGate sits between the AI client and your database so every tool call goes through a predictable, deterministic policy gate:

- **Auto-allow safe reads and small invoices:** Read-only lookups (`list_customers`, `list_bookings`, `list_invoices`, `get_skill`) and USD invoices up to `$500.00` (both single and rolling 24-hour per-customer totals) run right away.
- **Pause high-risk writes for a human:** Invoices over `$500.00`, rolling 24-hour totals over `$500.00`, every refund (even under `$500`), every booking cancellation, and every customer deletion wait in an approval queue until a verified human operator approves or rejects them.
- **Hard-block dangerous calls:** Raw SQL, cross-tenant selectors, policy override flags, and AI self-approval attempts return HTTP `403` immediately with zero database changes.
- **Fail closed:** If the audit log cannot be written, the request stops with HTTP `503` and changes nothing. Expired approval requests (older than 24 hours) return HTTP `410` and never auto-approve.
- **Try-it-live browser sandbox:** `src/core/surfaces/sandbox.ts` re-exports the exact `evaluatePolicy` logic from `src/core/policy.ts`, so visitors can test sample actions right in the browser with zero login and zero database writes.

## Architecture

```text
AI Agent Client
   |  Streamable HTTP (/mcp, 64 KB body cap, edge rate limits)
   v
Cloudflare Worker (src/worker/index.ts, @modelcontextprotocol/server 2.6.0)
   |-- Pure Policy Gate (src/core/policy.ts)
   |-- Bundled Playbook Skills (src/core/skills.ts)
   |-- Audit Redactor + HMAC-SHA256 Hash (src/core/audit.ts)
   |-- Operator JWT Verifier via Supabase JWKS (ES256/RS256 only, src/core/auth.ts)
   v
Supabase PostgreSQL (supabase/migrations/0001..0005)
   |-- FORCE RLS on all 6 base tables (no direct anon/authenticated writes)
   |-- Append-only audit_entries (BEFORE UPDATE/DELETE/TRUNCATE triggers)
   |-- Advisory-locked rolling 24h $500 cap + idempotency checks
   |-- Free-tier demo caps: max 25 open pending requests, max 100 demo writes per 24h
   |-- Redacted public views for dashboard reads (masked emails and operator IDs)
```

## Tools Exposed Over `/mcp`

| Tool | Policy Behavior | Notes |
|---|---|---|
| `list_customers` | `ALLOW` | Returns redacted `v_public_customers` (`masked_email` only). |
| `list_bookings` | `ALLOW` | Returns `v_public_bookings`. |
| `list_invoices` | `ALLOW` | Returns `v_public_invoices`. |
| `get_skill` | `ALLOW` | Returns static bundled playbooks (`opsgate-overview`, `opsgate-invoicing`, `opsgate-approvals`). |
| `create_invoice` | `ALLOW` <= `$500` / `REQUIRE_APPROVAL` > `$500` | Integer USD cents only; enforces rolling 24h cap under Postgres advisory lock. |
| `refund_invoice` | `REQUIRE_APPROVAL` | Never executes directly; target invoice must exist with `status = 'issued'`. |
| `cancel_booking` | `REQUIRE_APPROVAL` | Never executes directly; target booking must exist with `status = 'confirmed'`. |
| `delete_customer` | `REQUIRE_APPROVAL` | Never executes directly; archives customer (`status = 'archived'`). |

All write tools require a client-supplied `idempotency_key`. Replaying the same key with the same payload returns the original result; reusing it with a changed payload returns HTTP `409`.

## Security Safeguards

- **Operator JWT verification:** Only `ES256` and `RS256` tokens with valid `iss`, `aud = "authenticated"`, unexpired `exp`, and `app_metadata.role === "operator"` are accepted. `HS256` and `user_metadata` role claims are rejected.
- **Live operator check in SQL:** Approval and rejection RPCs re-check `auth.users` (`deleted_at`, `banned_until`, and `raw_app_meta_data->>'role' = 'operator'`).
- **Optional fail-closed MCP client key:** Set `MCP_API_KEY` to require a Bearer token on `/mcp` (`401` if missing or wrong). Set `MCP_REQUIRE_KEY=true` so a missing or blank `MCP_API_KEY` fails closed with HTTP `503` before touching the database.
- **Redaction at write and read time:** Emails are masked, `Authorization`/`Bearer` headers are scrubbed, bare JWT strings (`eyJ...`) are replaced with `[REDACTED_JWT]` in both TypeScript (`src/core/audit.ts`) and SQL (`public.redact_public_text`), and `operator_id` values are masked both on write (`0004`) and in `v_public_audit_timeline` (`0005`).
- **Strict CORS allowlist:** `ALLOWED_DASHBOARD_ORIGIN` and optional comma-separated `ALLOWED_PREVIEW_ORIGINS` accept exact HTTPS or localhost origins only (wildcards `*` are ignored). Responses always include `Vary: Origin`.
- **Abuse and free-tier protection:** Unauthenticated `401`/`403` approval calls and `429` rate-limit rejections write zero database rows. Open pending requests are capped at `25`, demo writes at `100` per 24 hours, and non-operator audit rows at `500` per 24 hours (human operators are never locked out). A 3-day Cloudflare Cron ping keeps Supabase Free awake.

## Verification and Security Review

OpsGate went through a three-round independent security review (see [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md)):

- **83/83** Vitest unit, HTTP adapter, and contract tests passing
- **24/24** deterministic attack scenarios passing with **0** bypasses (`docs/eval-scorecard.latest.json`)
- **18/18** PostgreSQL 16 isolation, cap, redaction, masking, and concurrency tests passing (`scripts/test-postgres-rls.sh`)
- **Live public endpoints** (`GET /health`, `/api/approvals`, `/api/audit`, `/api/evals`) checked with HTTP `200` and zero leaked emails, tokens, or raw operator IDs

**Honesty note on test scope:**
- `npm run eval` runs deterministic security checks over the real MCP Streamable HTTP wire in-process against a mock store (`executionMode: "in-process-wire"`).
- `npm run test:db` runs the SQL, Row-Level Security, trigger, cap, redaction, view masking, and parallel concurrency tests against a real ephemeral `postgres:16-alpine` container.
- Local tests do not replace ongoing monitoring on a live deployment.

## Run Locally

```bash
npm install
npm run typecheck
npm test
npm run eval
npm run test:db
npm run check:secrets
npm run check:emdash
```

## Deploy Your Own Instance

1. Create a Supabase project and apply `supabase/migrations/0001..0005` (and optionally `supabase/seed.sql` for sample demo data).
2. Update `SUPABASE_URL` and `ALLOWED_DASHBOARD_ORIGIN` in `wrangler.jsonc` to point at your own Supabase project and dashboard domain.
3. Configure Cloudflare Worker secrets with `wrangler secret put`:
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `AUDIT_HASH_PEPPER` (at least 32 random bytes)
   - `MCP_API_KEY` (recommended for private deployments, paired with `MCP_REQUIRE_KEY=true`)
4. Verify before deploying:

```bash
npm run check:wrangler
npx wrangler deploy --dry-run
```

## Repository Layout

- `src/core/`: Pure policy gate, Zod schemas, JWT verifier, audit redactor/hasher, bundled skills, and client facades (including `src/core/surfaces/sandbox.ts`).
- `src/client/`: Browser-safe HTTP adapter (`createHttpOpsGateAdapter`).
- `src/worker/`: Cloudflare Worker entry point, CORS/body/API-key guards, MCP handler, and Supabase REST/RPC adapter.
- `src/web/`, `src/shared-ui/`, `styles/`, `public/`: Public demo dashboard, browser-only "Try It Live" sandbox, and operator approval interface (React, Vite, Tailwind).
- `src/evals/`: Deterministic MCP security evaluation suite (`24` scenarios).
- `tests/`: Vitest unit, adapter, and contract test suites (`83` tests).
- `supabase/migrations/`: Hardened schema, triggers, views, masking, and atomic RPCs (`0001..0005`).
- `supabase/tests/`: PostgreSQL RLS, cap, redaction, and concurrency test script (`18` tests).
- `scripts/`: `test-postgres-rls.sh` and `check-secrets.mjs`.
- `docs/`: Latest eval scorecard (`eval-scorecard.latest.json`), security review summary (`SECURITY-REVIEW.md`), and brand icons.
