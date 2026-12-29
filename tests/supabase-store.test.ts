import { describe, expect, it } from "vitest";
import { createSupabaseStore } from "../src/worker/supabase";

describe("createSupabaseStore (PostgREST headers, view allowlist, atomic RPC & timeout)", () => {
  it("uses anonKey + forwarded operatorJwt for operator RPCs and serviceRoleKey for service RPCs", async () => {
    const captured: Array<{ url: string; headers: Headers }> = [];
    const fetchMock: typeof fetch = async (input, init) => {
      captured.push({ url: String(input), headers: new Headers(init?.headers) });
      return new Response(JSON.stringify({ status: "ok", http_status: 200 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const store = createSupabaseStore({
      supabaseUrl: "https://demo-project.supabase.co/",
      anonKey: "anon-key-123",
      serviceRoleKey: "service-role-key-456",
      fetchImpl: fetchMock,
    });

    await store.approvePendingAction("operator-jwt-789", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "ok", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    expect(captured[0]?.url).toBe("https://demo-project.supabase.co/rest/v1/rpc/approve_pending_action");
    expect(captured[0]?.headers.get("apikey")).toBe("anon-key-123");
    expect(captured[0]?.headers.get("Authorization")).toBe("Bearer operator-jwt-789");

    await store.proposeApprovalAtomic({
      p_tenant_id: "demo-tenant",
      p_action_type: "cancel_booking",
      p_target_id: "22222222-2222-4222-8222-222222222201",
      p_idempotency_key: "key-12345678",
      p_args_hash: "v1:abc",
      p_payload_redacted: {},
      p_payload_exec: {},
      p_rule_id: "RULE-02-CANCEL",
      p_request_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      p_policy_version: "1.0.0",
    });
    expect(captured[1]?.url).toBe("https://demo-project.supabase.co/rest/v1/rpc/propose_approval_atomic");
    expect(captured[1]?.headers.get("apikey")).toBe("service-role-key-456");

    await store.listPublicView("v_public_bookings", 10);
    await store.listPublicView("v_public_invoices", 10);
    await store.listPublicView("v_public_pending_approvals", 200, { status: "pending", bad: "ignored" });
    expect(captured[2]?.url).toContain("v_public_bookings");
    expect(captured[3]?.url).toContain("v_public_invoices");
    expect(captured[4]?.url).toContain("limit=50");
    expect(captured[4]?.url).toContain("status=eq.pending");
    expect(captured[4]?.url).not.toContain("bad=");
  });

  it("rejects HTTP 504 upstream errors, disallowed views, and timeouts", async () => {
    const store = createSupabaseStore({
      supabaseUrl: "https://demo-project.supabase.co",
      anonKey: "anon-key",
      serviceRoleKey: "service-key",
      fetchImpl: async () => new Response("gateway timeout", { status: 504 }),
    });
    await expect(store.listPublicView("v_public_customers", 10)).rejects.toThrow(/HTTP 504/);
    await expect(store.listPublicView("pg_shadow" as unknown as "v_public_customers", 10)).rejects.toThrow(/Disallowed view/);

    const slowStore = createSupabaseStore({
      supabaseUrl: "https://demo-project.supabase.co",
      anonKey: "anon-key",
      serviceRoleKey: "service-key",
      timeoutMs: 25,
      fetchImpl: async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("timeout", "TimeoutError")));
        }),
    });
    await expect(slowStore.listPublicView("v_public_eval_scorecard", 5)).rejects.toThrow(/timeout/i);
  });
});
