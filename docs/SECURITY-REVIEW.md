# OpsGate MCP Security Review Summary

OpsGate MCP underwent three rounds of independent adversarial testing before public release. This summary records what was tested, what issues were caught and fixed, and the final verified results.

## Final Verdict: PASS (Round 3)

| Check | Result |
|---|---|
| TypeScript type check (`npm run typecheck`) | PASS |
| Unit, adapter, and contract tests (`npm test`) | 83/83 PASS |
| Deterministic attack eval suite (`npm run eval`) | 24/24 PASS, 0 bypasses |
| PostgreSQL 16 RLS, cap, redaction, and concurrency suite (`npm run test:db`) | 18/18 PASS |
| Secret scan (`npm run check:secrets`) | PASS (0 findings) |
| Live public endpoints (`/health`, `/api/approvals`, `/api/audit`, `/api/evals`) | HTTP 200, 0 leaked emails, tokens, or raw operator IDs |

## Issues Found and Fixed During Review

1. **Optional `/mcp` client key lock (Round 1 -> Round 2 -> Round 3):**
   - Added `MCP_API_KEY` Bearer token verification on `/mcp` so private deployments can lock the endpoint (`401` on missing or wrong key).
   - Added fail-closed `MCP_REQUIRE_KEY=true` mode so a missing or blank `MCP_API_KEY` returns HTTP `503` before touching the store instead of running open.
2. **Operator ID masking in public audit views (Round 1 -> Round 2 -> Round 3):**
   - Added migration `0004_mask_public_audit_operator_id.sql` to mask operator UUIDs at write time (`op:<8chars>...`).
   - Added migration `0005_mask_audit_view_operator_id.sql` to also mask `operator_id` at read time inside `v_public_audit_timeline`, protecting historical rows as well.
3. **Test and documentation accuracy (Round 2 -> Round 3):**
   - Updated the PostgreSQL 16 battle-test suite (`scripts/test-postgres-rls.sh`) to verify both write-time and read-time operator ID masking.
   - Expanded the attack eval suite to `24` scenarios, including the fail-closed blank-key `503` check.

## Known Non-Blocking Notes (v1)

- `MCP_REQUIRE_KEY` currently checks strictly for the value `true` (case-insensitive, trimmed). Deployments should set `MCP_REQUIRE_KEY=true` verbatim.
- `v_public_audit_timeline` skips re-masking values already prefixed with `op:` (all current writes use the 8-character masked format from migration `0004`).
- The public demo Worker runs in open-demo mode on synthetic `demo-tenant` data so visitors can inspect the approval flow without credentials. Production client deployments should enable `MCP_REQUIRE_KEY=true` and `MCP_API_KEY`.
