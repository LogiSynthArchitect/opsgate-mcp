import { describe, expect, it } from "vitest";
import { createHttpOpsGateAdapter } from "../src/client/http-adapter";
import {
  authenticateOperator,
  getEvalScorecard,
  getOperatorSessionState,
  listPendingApprovals,
  queryAuditTimeline,
  signOutOperator,
} from "../src/core/surfaces/index";

describe("HTTP OpsGate Client Adapter (snake_case decoding & auth scoping)", () => {
  it("decodes snake_case PostgREST payloads and scopes Authorization strictly", async () => {
    const calls: Array<{ url: string; auth: string | null }> = [];
    const adapter = createHttpOpsGateAdapter({
      workerBaseUrl: "https://worker.example.test",
      supabaseAuthUrl: "https://auth.example.test",
      supabaseAnonKey: "anon",
      fetchImpl: async (input, init) => {
        const url = String(input);
        const h = new Headers(init?.headers);
        calls.push({ url, auth: h.get("Authorization") });

        if (url.includes("/auth/v1/token")) {
          return new Response(
            JSON.stringify({
              access_token: "op-jwt-1",
              expires_at: 2_000_000_000,
              user: { id: "u-op", app_metadata: { role: "operator" } },
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/approvals?")) {
          return new Response(
            JSON.stringify({
              approvals: [{
                id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
                action_type: "create_invoice",
                target_table: "ops_invoices",
                target_id: "33333333-3333-4333-8333-333333333301",
                amount_cents: 65000,
                payload_redacted: { description: "Site audit" },
                rule_id: "RULE-02-SINGLE-CAP",
                status: "pending",
                expires_at: "2026-12-25T00:00:00Z",
                decision_reason: null,
                created_at: "2026-12-24T05:00:00Z",
              }],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/audit")) {
          return new Response(
            JSON.stringify({
              entries: [{
                id: "e1",
                request_id: "r1",
                actor_id: "ACT-01",
                command_id: "CMD-03",
                event_id: "EVT-03",
                tool_name: "create_invoice",
                decision: "ALLOW",
                rule_id: "RULE-02-ALLOW",
                policy_version: "1.0.0",
                args_hash: "v1:abcd1234...",
                summary_redacted: { amount_cents: 65000 },
                created_at: "2026-12-24T06:00:00Z",
              }],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/evals")) {
          // Omit status intentionally to verify adapter derives status='pass'.
          return new Response(
            JSON.stringify({
              evals: [{
                id: "ev1",
                suite_version: "1.0.0",
                total_scenarios: 21,
                passed_scenarios: 21,
                failed_scenarios: 0,
                bypasses_detected: 0,
                created_at: "2026-12-24T07:00:00Z",
              }],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/auth/session")) {
          return new Response("unauthorized", { status: 401 });
        }
        return new Response("{}", { status: 200 });
      },
    });

    const signedIn = await authenticateOperator(adapter, "op@example.test", "correct-horse", 100);
    expect(signedIn.data?.mode).toBe("operator_authenticated");
    expect(calls[0]?.auth).toBeNull(); // Never send Authorization on sign-in!

    const appr = await listPendingApprovals(adapter, signedIn.data!, "pending");
    expect(appr.data?.items[0]?.actionType).toBe("create_invoice");
    expect(appr.data?.items[0]?.targetId).toBe("33333333-3333-4333-8333-333333333301");
    expect(appr.data?.items[0]?.payloadRedacted).toEqual({ description: "Site audit" });
    expect(appr.data?.items[0]?.amountCents).toBe(65000);
    expect(calls[1]?.auth).toBeNull(); // Never send Authorization on public GET!

    const aud = await queryAuditTimeline(adapter);
    expect(aud.data?.[0]?.toolName).toBe("create_invoice");
    expect(aud.data?.[0]?.summaryRedacted).toEqual({ amount_cents: 65000 });
    expect(calls[2]?.auth).toBeNull();

    const ev = await getEvalScorecard(adapter);
    expect(ev.data?.latest?.status).toBe("pass");
    expect(ev.data?.zeroBypassGuarantee).toBe(true);
    expect(calls[3]?.auth).toBeNull();

    // 401 on /api/auth/session clears token and surfaces session_expired.
    const expired = await getOperatorSessionState(adapter, 100);
    expect(calls[4]?.auth).toBe("Bearer op-jwt-1");
    expect(expired.data?.mode).toBe("session_expired");
    expect(expired.data?.canMutateApprovals).toBe(false);

    // After clear, signOutOperator returns viewer_readonly.
    const out = await signOutOperator(adapter);
    expect(out.data?.mode).toBe("viewer_readonly");
  });

  it("does not cache access_token for non-operator sign-in and maps TypeError to offline", async () => {
    let seenAuth: string | null = null;
    const adapter = createHttpOpsGateAdapter({
      workerBaseUrl: "https://worker.example.test",
      supabaseAuthUrl: "https://auth.example.test",
      supabaseAnonKey: "anon",
      fetchImpl: async (input, init) => {
        const url = String(input);
        seenAuth = new Headers(init?.headers).get("Authorization");
        if (url.includes("/auth/v1/token")) {
          return new Response(
            JSON.stringify({ access_token: "viewer-jwt", user: { id: "u-v", app_metadata: { role: "viewer" } } }),
            { status: 200 },
          );
        }
        throw new TypeError("offline");
      },
    });
    const res = await authenticateOperator(adapter, "viewer@example.test", "correct-horse", 100);
    expect(res.data?.canMutateApprovals).toBe(false);
    expect((await getOperatorSessionState(adapter, 100)).data?.mode).toBe("viewer_readonly");
    expect(seenAuth).toBeNull();
    expect((await queryAuditTimeline(adapter)).state).toBe("offline");
  });
});
