import { assertValidPepper, redactSummary } from "../core/audit";
import { extractBearerToken, verifyOperatorJwt } from "../core/auth";
import { maskClientIpKey, MAX_BODY_BYTES, readBodyWithByteCap } from "../core/http-guards";
import { DEMO_TENANT_ID } from "../core/policy";
import {
  ApproveActionBodySchema,
  AuditFilterSchema,
  RejectActionBodySchema,
  UuidSchema,
} from "../core/schemas";
import {
  buildCorsHeaders,
  isMcpKeyRequired,
  jsonResponse,
  verifyOptionalApiKey,
  type RateLimitBinding,
  type WorkerDeps,
  type WorkerEnv,
} from "./env";
import { createOpsGateMcpHandler } from "./mcp";
import { createSupabaseStore, type OpsGateStore } from "./supabase";

export type { WorkerDeps, WorkerEnv } from "./env";

const APPROVAL_STATUS_FILTER = new Set(["pending", "approved", "rejected", "expired"]);

async function checkLimit(limiter: RateLimitBinding, key: string): Promise<boolean> {
  return (await limiter.limit({ key })).success;
}

function getStore(env: WorkerEnv, deps: WorkerDeps): OpsGateStore {
  if (deps.createStore) return deps.createStore(env);
  return createSupabaseStore({
    supabaseUrl: env.SUPABASE_URL,
    anonKey: env.SUPABASE_ANON_KEY,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  });
}

async function handleApprovalDecision(
  request: Request,
  env: WorkerEnv,
  deps: WorkerDeps,
  store: OpsGateStore,
  requestId: string,
  action: "approve" | "reject",
  rawApprovalId: string,
  cors: Record<string, string>,
): Promise<Response> {
  const idParsed = UuidSchema.safeParse(rawApprovalId);
  if (!idParsed.success) {
    return jsonResponse({ error: "INVALID_APPROVAL_ID" }, 422, requestId, cors);
  }
  const token = extractBearerToken(request.headers.get("Authorization"));
  const auth = await verifyOperatorJwt(token, {
    supabaseUrl: env.SUPABASE_URL,
    jwksCacheMaxAgeMs: 300_000,
    jwksCooldownMs: 30_000,
    getKeyOverride: deps.getKeyOverride,
  });
  if (!auth.ok) {
    return jsonResponse({ error: auth.reasonCode, message: auth.message }, auth.httpStatus, requestId, cors);
  }
  const bodyRes = await readBodyWithByteCap(request, MAX_BODY_BYTES);
  if (!bodyRes.ok) {
    return jsonResponse({ error: "PAYLOAD_TOO_LARGE", message: bodyRes.error }, 413, requestId, cors);
  }
  let rawJson: unknown = {};
  if (bodyRes.text.trim().length > 0) {
    try {
      rawJson = JSON.parse(bodyRes.text);
    } catch {
      return jsonResponse({ error: "INVALID_JSON" }, 400, requestId, cors);
    }
  }
  if (action === "approve") {
    const parsed = ApproveActionBodySchema.safeParse(rawJson);
    if (!parsed.success) {
      return jsonResponse({ error: "VALIDATION_ERROR", issues: parsed.error.issues }, 422, requestId, cors);
    }
    const safeReason = parsed.data.decision_reason ? String(redactSummary(parsed.data.decision_reason)) : null;
    const res = await store.approvePendingAction(auth.operator.token, idParsed.data, safeReason, requestId);
    return jsonResponse(res, typeof res.http_status === "number" ? res.http_status : 500, requestId, cors);
  }
  const parsed = RejectActionBodySchema.safeParse(rawJson);
  if (!parsed.success) {
    return jsonResponse({ error: "VALIDATION_ERROR", message: "Non-empty decision_reason is required on reject." }, 422, requestId, cors);
  }
  const safeReason = String(redactSummary(parsed.data.decision_reason));
  const res = await store.rejectPendingAction(auth.operator.token, idParsed.data, safeReason, requestId);
  return jsonResponse(res, typeof res.http_status === "number" ? res.http_status : 500, requestId, cors);
}

export function createWorkerApp(deps: WorkerDeps = {}) {
  return {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
      const requestId = crypto.randomUUID();
      const url = new URL(request.url);
      const cors = buildCorsHeaders(request, env.ALLOWED_DASHBOARD_ORIGIN, env.ALLOWED_PREVIEW_ORIGINS);
      if (cors === null) {
        return jsonResponse({ error: "ORIGIN_FORBIDDEN" }, 403, requestId, { Vary: "Origin" });
      }
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { ...cors, "X-Request-Id": requestId } });
      }
      if (url.pathname === "/health" && request.method === "GET") {
        return jsonResponse({ ok: true, service: "opsgate-mcp", version: "0.1.0" }, 200, requestId, cors);
      }

      const clientKey = maskClientIpKey(request.headers.get("CF-Connecting-IP"));

      try {
        assertValidPepper(env.AUDIT_HASH_PEPPER);
      } catch {
        return jsonResponse({ error: "SERVER_MISCONFIGURED", message: "Missing or weak server signing pepper." }, 503, requestId, cors);
      }
      if (env.DEMO_TENANT_ID !== DEMO_TENANT_ID) {
        return jsonResponse({ error: "SERVER_MISCONFIGURED", message: "DEMO_TENANT_ID mismatch." }, 503, requestId, cors);
      }

      try {
        if (url.pathname === "/mcp") {
          if (!(await checkLimit(env.MCP_RATE_LIMITER, `mcp:${clientKey}`))) {
            return jsonResponse({ error: "RATE_LIMITED" }, 429, requestId, cors);
          }
          if (isMcpKeyRequired(env.MCP_REQUIRE_KEY) && !(env.MCP_API_KEY ?? "").trim()) {
            return jsonResponse(
              { error: "SERVER_MISCONFIGURED", message: "MCP_REQUIRE_KEY is enabled but MCP_API_KEY is missing or blank." },
              503,
              requestId,
              cors,
            );
          }
          if (!(await verifyOptionalApiKey(env.MCP_API_KEY, request.headers.get("Authorization")))) {
            return jsonResponse(
              { error: "UNAUTHORIZED_MCP_CLIENT", message: "Valid MCP API key Bearer token is required." },
              401,
              requestId,
              cors,
            );
          }
          const bodyRes = await readBodyWithByteCap(request, MAX_BODY_BYTES);
          if (!bodyRes.ok) {
            return jsonResponse({ error: "PAYLOAD_TOO_LARGE", message: bodyRes.error }, 413, requestId, cors);
          }
          const reqHeaders = new Headers(request.headers);
          reqHeaders.delete("content-length");
          const boundedReq = new Request(request.url, {
            method: request.method,
            headers: reqHeaders,
            body: request.method === "GET" || request.method === "HEAD" ? undefined : bodyRes.text,
          });
          const store = getStore(env, deps);
          const handler = createOpsGateMcpHandler(env, store, requestId);
          const mcpRes = await handler.fetch(boundedReq);
          const headers = new Headers(mcpRes.headers);
          headers.set("X-Request-Id", requestId);
          headers.set("X-Content-Type-Options", "nosniff");
          for (const [k, v] of Object.entries(cors)) headers.set(k, v);
          return new Response(mcpRes.body, { status: mcpRes.status, headers });
        }

        const approvalMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)\/(approve|reject)$/);
        if (approvalMatch && request.method === "POST") {
          if (!(await checkLimit(env.APPROVAL_RATE_LIMITER, `approve:${clientKey}`))) {
            return jsonResponse({ error: "RATE_LIMITED" }, 429, requestId, cors);
          }
          const store = getStore(env, deps);
          return await handleApprovalDecision(request, env, deps, store, requestId, approvalMatch[2] as "approve" | "reject", approvalMatch[1]!, cors);
        }

        if (url.pathname === "/api/auth/session" && request.method === "GET") {
          if (!(await checkLimit(env.AUTH_RATE_LIMITER, `auth:${clientKey}`))) {
            return jsonResponse({ error: "RATE_LIMITED" }, 429, requestId, cors);
          }
          const token = extractBearerToken(request.headers.get("Authorization"));
          const auth = await verifyOperatorJwt(token, {
            supabaseUrl: env.SUPABASE_URL,
            jwksCacheMaxAgeMs: 300_000,
            jwksCooldownMs: 30_000,
            getKeyOverride: deps.getKeyOverride,
          });
          if (!auth.ok) return jsonResponse({ error: auth.reasonCode }, auth.httpStatus, requestId, cors);
          return jsonResponse({ authenticated: true, role: "operator", user_id: auth.operator.userId, exp: auth.operator.exp }, 200, requestId, cors);
        }

        if (url.pathname === "/api/audit" && request.method === "GET") {
          if (!(await checkLimit(env.PUBLIC_READ_RATE_LIMITER, `read:${clientKey}`))) {
            return jsonResponse({ error: "RATE_LIMITED" }, 429, requestId, cors);
          }
          const rawFilters: Record<string, string> = {};
          for (const key of ["decision", "tool_name", "request_id", "limit"] as const) {
            const val = url.searchParams.get(key);
            if (val !== null) rawFilters[key] = val;
          }
          const parsed = AuditFilterSchema.safeParse(rawFilters);
          if (!parsed.success) return jsonResponse({ error: "VALIDATION_ERROR", issues: parsed.error.issues }, 422, requestId, cors);
          const filters: Record<string, string> = {};
          if (parsed.data.decision) filters.decision = parsed.data.decision;
          if (parsed.data.tool_name) filters.tool_name = parsed.data.tool_name;
          if (parsed.data.request_id) filters.request_id = parsed.data.request_id;
          const entries = await getStore(env, deps).listPublicView("v_public_audit_timeline", parsed.data.limit, filters);
          return jsonResponse({ entries }, 200, requestId, { ...cors, "Cache-Control": "public, max-age=5" });
        }

        if (url.pathname === "/api/approvals" && request.method === "GET") {
          if (!(await checkLimit(env.PUBLIC_READ_RATE_LIMITER, `read:${clientKey}`))) {
            return jsonResponse({ error: "RATE_LIMITED" }, 429, requestId, cors);
          }
          const st = url.searchParams.get("status");
          const filters: Record<string, string> = st && APPROVAL_STATUS_FILTER.has(st) ? { status: st } : {};
          const approvals = await getStore(env, deps).listPublicView("v_public_pending_approvals", 50, filters);
          return jsonResponse({ approvals }, 200, requestId, { ...cors, "Cache-Control": "public, max-age=5" });
        }

        if (url.pathname === "/api/evals" && request.method === "GET") {
          if (!(await checkLimit(env.PUBLIC_READ_RATE_LIMITER, `read:${clientKey}`))) {
            return jsonResponse({ error: "RATE_LIMITED" }, 429, requestId, cors);
          }
          const evals = await getStore(env, deps).listPublicView("v_public_eval_scorecard", 10);
          return jsonResponse({ evals }, 200, requestId, { ...cors, "Cache-Control": "public, max-age=15" });
        }

        return jsonResponse({ error: "NOT_FOUND" }, 404, requestId, cors);
      } catch {
        return jsonResponse({ error: "INTERNAL_ERROR", request_id: requestId }, 500, requestId, cors);
      }
    },
    async scheduled(_event: unknown, env: WorkerEnv): Promise<void> {
      if (!env.SUPABASE_URL || env.SUPABASE_URL.includes("YOUR_PROJECT_REF")) {
        return;
      }
      await getStore(env, deps).listPublicView("v_public_eval_scorecard", 1).catch(() => undefined);
    },
  };
}

export default createWorkerApp();
