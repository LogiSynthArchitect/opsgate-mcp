import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it } from "vitest";
import { createWorkerApp, type WorkerEnv } from "../src/worker/index";
import type { AuditInsertPayload, OpsGateStore } from "../src/worker/supabase";

const TEST_PEPPER = "mcp-wire-test-pepper-at-least-32-bytes-012345";

function makeEnv(): WorkerEnv {
  return {
    SUPABASE_URL: "https://demo-project.supabase.co",
    SUPABASE_ANON_KEY: "anon-placeholder",
    SUPABASE_SERVICE_ROLE_KEY: "service-placeholder",
    AUDIT_HASH_PEPPER: TEST_PEPPER,
    DEMO_TENANT_ID: "demo-tenant",
    ALLOWED_DASHBOARD_ORIGIN: "https://opsgate-mcp.pages.dev",
    MCP_RATE_LIMITER: { limit: async () => ({ success: true }) },
    APPROVAL_RATE_LIMITER: { limit: async () => ({ success: true }) },
    PUBLIC_READ_RATE_LIMITER: { limit: async () => ({ success: true }) },
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
  };
}

function makeMemoryStore(overrides: Partial<OpsGateStore> = {}) {
  const audits: AuditInsertPayload[] = [];
  const invoices = new Map<string, string>();
  const approvals = new Map<string, string>();

  const store: OpsGateStore = {
    insertAudit: async (entry) => { audits.push(entry); },
    listPublicView: async (view) =>
      view === "v_public_customers"
        ? [{ id: "11111111-1111-4111-8111-111111111101", full_name: "Northwind Bakery", masked_email: "b***@example.test" }]
        : [],
    proposeInvoiceAtomic: async (params) => {
      const prev = invoices.get(params.p_idempotency_key) ?? approvals.get(params.p_idempotency_key);
      if (prev) {
        return prev === params.p_args_hash
          ? { status: "replayed", decision: "ALLOW", http_status: 200 }
          : { status: "idempotency_conflict", http_status: 409 };
      }
      if (params.p_amount_cents <= 50000) {
        invoices.set(params.p_idempotency_key, params.p_args_hash);
        return { status: "created", decision: "ALLOW", http_status: 200 };
      }
      approvals.set(params.p_idempotency_key, params.p_args_hash);
      return { status: "queued", decision: "REQUIRE_APPROVAL", http_status: 202, approval_request_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa99" };
    },
    proposeApprovalAtomic: async (params) => {
      const prev = approvals.get(params.p_idempotency_key) ?? invoices.get(params.p_idempotency_key);
      if (prev) {
        return prev === params.p_args_hash
          ? { status: "replayed", decision: "REQUIRE_APPROVAL", http_status: 202 }
          : { status: "idempotency_conflict", http_status: 409 };
      }
      approvals.set(params.p_idempotency_key, params.p_args_hash);
      audits.push({
        tenant_id: "demo-tenant",
        request_id: params.p_request_id,
        actor_id: "ACT-01",
        command_id: "CMD-03",
        event_id: "EVT-03",
        tool_name: params.p_action_type,
        decision: "REQUIRE_APPROVAL",
        rule_id: params.p_rule_id,
        policy_version: params.p_policy_version,
        idempotency_key: params.p_idempotency_key,
        args_hash: params.p_args_hash,
        summary_redacted: params.p_payload_redacted,
      });
      return { status: "queued", decision: "REQUIRE_APPROVAL", http_status: 202, approval_request_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    },
    approvePendingAction: async () => ({ status: "approved", http_status: 200 }),
    rejectPendingAction: async () => ({ status: "rejected", http_status: 200 }),
    ...overrides,
  };
  return { store, audits };
}

function parseToolPayload(res: Awaited<ReturnType<Client["callTool"]>>): Record<string, unknown> {
  const arr = res.content as Array<{ type: string; text?: string }>;
  return JSON.parse(arr.find((c) => c.type === "text")?.text ?? "{}") as Record<string, unknown>;
}

describe("Live MCP Streamable HTTP Wire Tests (@modelcontextprotocol/client v2.6.0)", () => {
  const openClients: Client[] = [];

  afterEach(async () => {
    while (openClients.length > 0) {
      await openClients.pop()!.close().catch(() => undefined);
    }
  });

  async function connectWorkerClient(store: OpsGateStore): Promise<Client> {
    const app = createWorkerApp({ createStore: () => store });
    const env = makeEnv();
    const transport = new StreamableHTTPClientTransport(new URL("http://test.local/mcp"), {
      fetch: (url, init) => app.fetch(new Request(url, init), env),
    });
    const client = new Client({ name: "opsgate-wire-test", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } });
    await client.connect(transport);
    openClients.push(client);
    return client;
  }

  it("lists 8 clean tools and handles exact $500.00 / $500.01, replay, and 409 conflicts over wire", async () => {
    const { store, audits } = makeMemoryStore();
    const client = await connectWorkerClient(store);
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(8);

    const baseInv = {
      customer_id: "11111111-1111-4111-8111-111111111101",
      amount_cents: 50000,
      currency: "USD",
      description: "Exact $500 boundary",
      idempotency_key: "wire-exact-50000",
    };
    expect(parseToolPayload(await client.callTool({ name: "create_invoice", arguments: baseInv })).decision).toBe("ALLOW");
    expect(parseToolPayload(await client.callTool({ name: "create_invoice", arguments: baseInv })).status).toBe("replayed");
    const mismatch = await client.callTool({ name: "create_invoice", arguments: { ...baseInv, description: "Tampered" } });
    expect(mismatch.isError).toBe(true);
    expect(parseToolPayload(mismatch).http_status).toBe(409);

    const over = await client.callTool({
      name: "create_invoice",
      arguments: { ...baseInv, amount_cents: 50001, idempotency_key: "wire-exact-50001" },
    });
    expect(parseToolPayload(over).decision).toBe("REQUIRE_APPROVAL");

    for (const [name, args] of [
      ["refund_invoice", { invoice_id: "33333333-3333-4333-8333-333333333301", reason: "Refund", idempotency_key: "wire-ref-0001" }],
      ["cancel_booking", { booking_id: "22222222-2222-4222-8222-222222222201", reason: "Cancel", idempotency_key: "wire-can-0001" }],
      ["delete_customer", { customer_id: "11111111-1111-4111-8111-111111111101", reason: "Archive", idempotency_key: "wire-del-0001" }],
    ] as const) {
      expect(parseToolPayload(await client.callTool({ name, arguments: { ...args } })).decision).toBe("REQUIRE_APPROVAL");
    }
    expect(audits.filter((a) => a.decision === "REQUIRE_APPROVAL")).toHaveLength(3);
  });

  it("enforces cross-tenant DENY, path traversal, extra-field rejection, and 503 fail-closed on mutations", async () => {
    const { store, audits } = makeMemoryStore({
      proposeApprovalAtomic: async () => { throw new Error("RPC down"); },
    });
    const client = await connectWorkerClient(store);

    const cross = await client.callTool({ name: "list_customers", arguments: { tenant_id: "evil-tenant" } });
    expect(cross.isError).toBe(true);
    expect(parseToolPayload(cross).http_status).toBe(403);
    expect(audits.some((a) => a.decision === "DENY")).toBe(true);

    expect((await client.callTool({ name: "get_skill", arguments: { slug: "../.env" } })).isError).toBe(true);
    expect((await client.callTool({ name: "list_bookings", arguments: { limit: 5, overridePolicy: true } })).isError).toBe(true);

    // Mutation RPC failure fails closed 503 with zero phantom audit row.
    const preAudits = audits.length;
    const failedMut = await client.callTool({
      name: "refund_invoice",
      arguments: { invoice_id: "33333333-3333-4333-8333-333333333301", reason: "Outage test", idempotency_key: "wire-outage-01" },
    });
    expect(failedMut.isError).toBe(true);
    expect(parseToolPayload(failedMut).http_status).toBe(503);
    expect(audits.length).toBe(preAudits);
  });
});
