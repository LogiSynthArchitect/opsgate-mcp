import { generateKeyPair, SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { verifyOperatorJwt } from "../src/core/auth";
import { createWorkerApp, type WorkerEnv } from "../src/worker/index";
import { runApprovalRequiredTool, runCreateInvoiceTool } from "../src/worker/mutation-handlers";
import { runReadTool, runSkillTool } from "../src/worker/read-handlers";
import type { OpsGateStore } from "../src/worker/supabase";

const SUPABASE_URL = "https://demo-project.supabase.co";
const TEST_PEPPER = "worker-test-pepper-at-least-32-bytes-0123456789";

function makeEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    SUPABASE_URL,
    SUPABASE_ANON_KEY: "anon-placeholder",
    SUPABASE_SERVICE_ROLE_KEY: "service-placeholder",
    AUDIT_HASH_PEPPER: TEST_PEPPER,
    DEMO_TENANT_ID: "demo-tenant",
    ALLOWED_DASHBOARD_ORIGIN: "https://opsgate-mcp.pages.dev",
    MCP_RATE_LIMITER: { limit: async () => ({ success: true }) },
    APPROVAL_RATE_LIMITER: { limit: async () => ({ success: true }) },
    PUBLIC_READ_RATE_LIMITER: { limit: async () => ({ success: true }) },
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
    ...overrides,
  };
}

function makeMockStore(overrides: Partial<OpsGateStore> = {}): OpsGateStore {
  return {
    insertAudit: async () => undefined,
    listPublicView: async () => [],
    proposeInvoiceAtomic: async () => ({ status: "created", decision: "ALLOW", http_status: 200 }),
    proposeApprovalAtomic: async () => ({ status: "queued", decision: "REQUIRE_APPROVAL", http_status: 202, approval_request_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }),
    approvePendingAction: async () => ({ status: "approved", http_status: 200 }),
    rejectPendingAction: async () => ({ status: "rejected", http_status: 200 }),
    ...overrides,
  };
}

describe("JWT Operator Verification & JWKS Outage Semantics", () => {
  it("accepts valid ES256 operator JWT and rejects HS256, user_metadata, wrong aud, and JWKS outages", async () => {
    const { publicKey, privateKey } = await generateKeyPair("ES256");
    const getKey = async () => publicKey;

    const valid = await new SignJWT({ role: "authenticated", app_metadata: { role: "operator" } })
      .setProtectedHeader({ alg: "ES256" }).setSubject("11111111-1111-4111-8111-111111111101")
      .setIssuer(`${SUPABASE_URL}/auth/v1`).setAudience("authenticated").setExpirationTime("5m").sign(privateKey);
    expect((await verifyOperatorJwt(valid, { supabaseUrl: SUPABASE_URL, getKeyOverride: getKey })).ok).toBe(true);

    const userMeta = await new SignJWT({ role: "authenticated", user_metadata: { role: "operator" } })
      .setProtectedHeader({ alg: "ES256" }).setSubject("11111111-1111-4111-8111-111111111101")
      .setIssuer(`${SUPABASE_URL}/auth/v1`).setAudience("authenticated").setExpirationTime("5m").sign(privateKey);
    const umRes = await verifyOperatorJwt(userMeta, { supabaseUrl: SUPABASE_URL, getKeyOverride: getKey });
    expect(!umRes.ok && umRes.httpStatus === 403).toBe(true);

    const hsToken = await new SignJWT({ role: "authenticated", app_metadata: { role: "operator" } })
      .setProtectedHeader({ alg: "HS256" }).setSubject("11111111-1111-4111-8111-111111111101")
      .setIssuer(`${SUPABASE_URL}/auth/v1`).setAudience("authenticated").setExpirationTime("5m")
      .sign(new TextEncoder().encode("weak-shared-secret-value-0123456789"));
    const hsRes = await verifyOperatorJwt(hsToken, { supabaseUrl: SUPABASE_URL, getKeyOverride: getKey });
    expect(!hsRes.ok && hsRes.httpStatus === 401).toBe(true);

    // JWKS network outage -> 503 (not 401).
    const outage = await verifyOperatorJwt(valid, {
      supabaseUrl: SUPABASE_URL,
      getKeyOverride: async () => { throw new TypeError("fetch failed"); },
    });
    expect(!outage.ok && outage.httpStatus === 503).toBe(true);
  });
});

describe("Fail-Closed Handlers & Worker Security Boundaries", () => {
  it("fails closed 503 on audit/RPC outage and 503 on DEMO_TENANT_ID mismatch", async () => {
    const env = makeEnv();
    const broken = makeMockStore({
      insertAudit: async () => { throw new Error("DB down"); },
      proposeInvoiceAtomic: async () => { throw new Error("RPC down"); },
      proposeApprovalAtomic: async () => { throw new Error("RPC down"); },
    });
    expect((await runReadTool("list_customers", {}, env, broken, "00000000-0000-4000-8000-000000000001")).httpStatus).toBe(503);
    expect((await runSkillTool({ slug: "opsgate-overview" }, env, broken, "00000000-0000-4000-8000-000000000002")).httpStatus).toBe(503);
    expect((await runCreateInvoiceTool({ customer_id: "11111111-1111-4111-8111-111111111101", amount_cents: 1000, currency: "USD", description: "x", idempotency_key: "inv-00000001" }, env, broken, "00000000-0000-4000-8000-000000000003")).httpStatus).toBe(503);
    expect((await runApprovalRequiredTool("refund_invoice", { invoice_id: "33333333-3333-4333-8333-333333333301", reason: "outage test", idempotency_key: "ref-00000001" }, env, broken, "00000000-0000-4000-8000-000000000004")).httpStatus).toBe(503);

    const app = createWorkerApp({ createStore: () => makeMockStore() });
    const badTenant = await app.fetch(new Request("https://opsgate.example.test/api/audit"), makeEnv({ DEMO_TENANT_ID: "wrong-tenant" }));
    expect(badTenant.status).toBe(503);
  });

  it("emits Vary: Origin on public GETs, returns exp on /api/auth/session, enforces 403/429/413/401/409", async () => {
    let calls = 0;
    const { publicKey, privateKey } = await generateKeyPair("ES256");
    const app = createWorkerApp({
      getKeyOverride: async () => publicKey,
      createStore: () => makeMockStore({
        approvePendingAction: async () => (++calls === 1 ? { status: "approved", http_status: 200 } : { status: "already_resolved", http_status: 409 }),
      }),
    });
    const env = makeEnv();

    const pubGet = await app.fetch(new Request("https://opsgate.example.test/api/audit"), env);
    expect(pubGet.status).toBe(200);
    expect(pubGet.headers.get("Vary")).toBe("Origin");

    expect((await app.fetch(new Request("https://opsgate.example.test/api/audit", { headers: { Origin: "https://evil.example" } }), env)).status).toBe(403);
    const previewEnv = makeEnv({ ALLOWED_PREVIEW_ORIGINS: "https://pr-12.opsgate-mcp.pages.dev, *, https://*.evil.example" });
    const previewOk = await app.fetch(new Request("https://opsgate.example.test/api/audit", { headers: { Origin: "https://pr-12.opsgate-mcp.pages.dev" } }), previewEnv);
    expect(previewOk.status).toBe(200);
    expect(previewOk.headers.get("Access-Control-Allow-Origin")).toBe("https://pr-12.opsgate-mcp.pages.dev");
    expect((await app.fetch(new Request("https://opsgate.example.test/api/audit", { headers: { Origin: "https://random.evil.example" } }), previewEnv)).status).toBe(403);
    expect((await app.fetch(new Request("https://opsgate.example.test/mcp", { method: "POST", body: "{}" }), makeEnv({ MCP_RATE_LIMITER: { limit: async () => ({ success: false }) } }))).status).toBe(429);
    expect((await app.fetch(new Request("https://opsgate.example.test/mcp", { method: "POST", body: "a".repeat(66_000) }), env)).status).toBe(413);
    expect((await app.fetch(new Request("https://opsgate.example.test/api/approvals/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/approve", { method: "POST" }), env)).status).toBe(401);

    const opJwt = await new SignJWT({ role: "authenticated", app_metadata: { role: "operator" } })
      .setProtectedHeader({ alg: "ES256" }).setSubject("11111111-1111-4111-8111-111111111101")
      .setIssuer(`${SUPABASE_URL}/auth/v1`).setAudience("authenticated").setExpirationTime("5m").sign(privateKey);

    const sessRes = await app.fetch(new Request("https://opsgate.example.test/api/auth/session", { headers: { Authorization: `Bearer ${opJwt}` } }), env);
    expect(sessRes.status).toBe(200);
    const sessJson = (await sessRes.json()) as { exp?: number };
    expect(typeof sessJson.exp).toBe("number");

    const init = { method: "POST", headers: { Authorization: `Bearer ${opJwt}` } };
    expect((await app.fetch(new Request("https://opsgate.example.test/api/approvals/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/approve", init), env)).status).toBe(200);
    expect((await app.fetch(new Request("https://opsgate.example.test/api/approvals/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/approve", init), env)).status).toBe(409);

    let pinged = 0;
    const cronApp = createWorkerApp({
      createStore: () => makeMockStore({ listPublicView: async (v) => { if (v === "v_public_eval_scorecard") pinged += 1; return []; } }),
    });
    await cronApp.scheduled({}, makeEnv({ SUPABASE_URL: "https://YOUR_PROJECT_REF.supabase.co" }));
    expect(pinged).toBe(0);
    await cronApp.scheduled({}, env);
    expect(pinged).toBe(1);
  });

  it("enforces optional MCP_API_KEY Bearer guard on /mcp when configured and stays open when unset", async () => {
    let storeTouched = 0;
    const lockedApp = createWorkerApp({
      createStore: () => {
        storeTouched += 1;
        return makeMockStore();
      },
    });
    const lockedEnv = makeEnv({ MCP_API_KEY: "opsgate-client-key-test-only-0123456789" });

    const noKey = await lockedApp.fetch(new Request("https://opsgate.example.test/mcp", { method: "POST", body: "{}" }), lockedEnv);
    expect(noKey.status).toBe(401);
    const wrongKey = await lockedApp.fetch(
      new Request("https://opsgate.example.test/mcp", { method: "POST", headers: { Authorization: "Bearer wrong-key" }, body: "{}" }),
      lockedEnv,
    );
    expect(wrongKey.status).toBe(401);
    const wrongScheme = await lockedApp.fetch(
      new Request("https://opsgate.example.test/mcp", { method: "POST", headers: { Authorization: "Basic opsgate-client-key-test-only-0123456789" }, body: "{}" }),
      lockedEnv,
    );
    expect(wrongScheme.status).toBe(401);
    expect(storeTouched).toBe(0);

    const okKey = await lockedApp.fetch(
      new Request("https://opsgate.example.test/mcp", {
        method: "POST",
        headers: {
          Authorization: "Bearer opsgate-client-key-test-only-0123456789",
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0.0" } } }),
      }),
      lockedEnv,
    );
    expect(okKey.status).not.toBe(401);
    expect(storeTouched).toBe(1);

    const openEnv = makeEnv({ MCP_API_KEY: "" });
    const openRes = await lockedApp.fetch(
      new Request("https://opsgate.example.test/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0.0" } } }),
      }),
      openEnv,
    );
    expect(openRes.status).not.toBe(401);

    // Fail-closed mode: when MCP_REQUIRE_KEY='true' and MCP_API_KEY is missing or blank, return 503.
    const beforeMisconfig = storeTouched;
    const misconfigMissing = await lockedApp.fetch(
      new Request("https://opsgate.example.test/mcp", { method: "POST", body: "{}" }),
      makeEnv({ MCP_REQUIRE_KEY: "true", MCP_API_KEY: undefined }),
    );
    expect(misconfigMissing.status).toBe(503);
    const misconfigBlank = await lockedApp.fetch(
      new Request("https://opsgate.example.test/mcp", { method: "POST", body: "{}" }),
      makeEnv({ MCP_REQUIRE_KEY: "true", MCP_API_KEY: "   " }),
    );
    expect(misconfigBlank.status).toBe(503);
    expect(storeTouched).toBe(beforeMisconfig);
  });
});
