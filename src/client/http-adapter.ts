import * as z from "zod/v4";
import {
  PortOfflineError,
  type ApprovalItemRecord,
  type AuditEntryRecord,
  type EvalRunRecord,
  type MutationAck,
  type OpsGateClientPort,
  type RawOperatorSession,
} from "../core/surfaces/client-port";

export interface HttpAdapterConfig {
  workerBaseUrl: string;
  supabaseAuthUrl: string;
  supabaseAnonKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const RawApprovalSchema = z.object({
  id: z.string(),
  action_type: z.string(),
  target_table: z.string(),
  target_id: z.string().nullable().default(null),
  amount_cents: z.number().nullable(),
  payload_redacted: z.record(z.string(), z.unknown()).default({}),
  rule_id: z.string(),
  status: z.enum(["pending", "approved", "rejected", "expired"]),
  expires_at: z.string(),
  decision_reason: z.string().nullable(),
  created_at: z.string(),
});

const RawAuditSchema = z.object({
  id: z.string(),
  request_id: z.string(),
  actor_id: z.string(),
  command_id: z.string(),
  event_id: z.string(),
  tool_name: z.string(),
  decision: z.enum(["ALLOW", "REQUIRE_APPROVAL", "DENY", "APPROVED", "REJECTED"]),
  rule_id: z.string(),
  policy_version: z.string(),
  args_hash: z.string(),
  summary_redacted: z.record(z.string(), z.unknown()).default({}),
  created_at: z.string(),
});

const RawEvalSchema = z.object({
  id: z.string(),
  suite_version: z.string(),
  total_scenarios: z.number().int().nonnegative(),
  passed_scenarios: z.number().int().nonnegative(),
  failed_scenarios: z.number().int().nonnegative(),
  bypasses_detected: z.number().int().nonnegative(),
  status: z.enum(["pass", "fail"]).optional(),
  created_at: z.string(),
});

function mapApproval(row: z.infer<typeof RawApprovalSchema>): ApprovalItemRecord {
  return {
    id: row.id,
    actionType: row.action_type,
    targetTable: row.target_table,
    targetId: row.target_id,
    amountCents: row.amount_cents,
    payloadRedacted: row.payload_redacted,
    ruleId: row.rule_id,
    status: row.status,
    expiresAt: row.expires_at,
    decisionReason: row.decision_reason,
    createdAt: row.created_at,
  };
}

function mapAudit(row: z.infer<typeof RawAuditSchema>): AuditEntryRecord {
  return {
    id: row.id,
    requestId: row.request_id,
    actorId: row.actor_id,
    commandId: row.command_id,
    eventId: row.event_id,
    toolName: row.tool_name,
    decision: row.decision,
    ruleId: row.rule_id,
    policyVersion: row.policy_version,
    argsHash: row.args_hash,
    summaryRedacted: row.summary_redacted,
    createdAt: row.created_at,
  };
}

function mapEval(row: z.infer<typeof RawEvalSchema>): EvalRunRecord {
  const derived: "pass" | "fail" =
    row.failed_scenarios === 0 && row.bypasses_detected === 0 && row.total_scenarios > 0
      ? "pass"
      : "fail";
  return {
    id: row.id,
    suiteVersion: row.suite_version,
    totalScenarios: row.total_scenarios,
    passedScenarios: row.passed_scenarios,
    failedScenarios: row.failed_scenarios,
    bypassesDetected: row.bypasses_detected,
    status: row.status ?? derived,
    createdAt: row.created_at,
  };
}

/**
 * Browser-safe HTTP adapter implementing OpsGateClientPort outside src/core/.
 * Keeps the operator Bearer JWT strictly in memory, validates/maps snake_case
 * PostgREST payloads into camelCase domain records, and only attaches Authorization
 * on authenticated Worker routes (never on public cacheable GETs or sign-in).
 */
export function createHttpOpsGateAdapter(config: HttpAdapterConfig): OpsGateClientPort {
  const apiBase = config.workerBaseUrl.replace(/\/+$/, "");
  const authBase = config.supabaseAuthUrl.replace(/\/+$/, "");
  const doFetch = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 5000;
  let inMemoryAccessToken: string | null = null;
  let inMemoryExpUnixSec: number | null = null;

  async function request(url: string, init: RequestInit = {}, withAuth = false): Promise<Response> {
    try {
      return await doFetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "Content-Type": "application/json",
          ...(withAuth && inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {}),
          ...(init.headers ?? {}),
        },
      });
    } catch (err) {
      if (err instanceof TypeError) {
        throw new PortOfflineError();
      }
      throw err;
    }
  }

  return {
    async fetchPendingApprovals(statusFilter): Promise<ApprovalItemRecord[]> {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await request(`${apiBase}/api/approvals${qs}`, { method: "GET" }, false);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { approvals?: unknown[] };
      return z.array(RawApprovalSchema).parse(json.approvals ?? []).map(mapApproval);
    },

    async postApproveAction(requestId: string, decisionReason?: string): Promise<MutationAck> {
      const res = await request(
        `${apiBase}/api/approvals/${encodeURIComponent(requestId)}/approve`,
        { method: "POST", body: JSON.stringify(decisionReason ? { decision_reason: decisionReason } : {}) },
        true,
      );
      if (res.status === 401) {
        inMemoryAccessToken = null;
        inMemoryExpUnixSec = null;
      }
      const json = (await res.json().catch(() => ({}))) as { status?: string };
      return { ok: res.ok, httpStatus: res.status, status: json.status ?? (res.ok ? "approved" : "error") };
    },

    async postRejectAction(requestId: string, decisionReason: string): Promise<MutationAck> {
      const res = await request(
        `${apiBase}/api/approvals/${encodeURIComponent(requestId)}/reject`,
        { method: "POST", body: JSON.stringify({ decision_reason: decisionReason }) },
        true,
      );
      if (res.status === 401) {
        inMemoryAccessToken = null;
        inMemoryExpUnixSec = null;
      }
      const json = (await res.json().catch(() => ({}))) as { status?: string };
      return { ok: res.ok, httpStatus: res.status, status: json.status ?? (res.ok ? "rejected" : "error") };
    },

    async fetchAuditTimeline(filters): Promise<AuditEntryRecord[]> {
      const params = new URLSearchParams({ limit: String(filters.limit) });
      if (filters.decision) params.set("decision", filters.decision);
      if (filters.toolName) params.set("tool_name", filters.toolName);
      if (filters.requestId) params.set("request_id", filters.requestId);
      const res = await request(`${apiBase}/api/audit?${params.toString()}`, { method: "GET" }, false);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { entries?: unknown[] };
      return z.array(RawAuditSchema).parse(json.entries ?? []).map(mapAudit);
    },

    async fetchEvalScorecard(): Promise<EvalRunRecord[]> {
      const res = await request(`${apiBase}/api/evals`, { method: "GET" }, false);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { evals?: unknown[] };
      return z.array(RawEvalSchema).parse(json.evals ?? []).map(mapEval);
    },

    async fetchOperatorSession(): Promise<RawOperatorSession> {
      if (!inMemoryAccessToken) {
        return { userId: null, role: null, expUnixSec: null };
      }
      const res = await request(`${apiBase}/api/auth/session`, { method: "GET" }, true);
      if (res.status === 401 || res.status === 403) {
        const hadToken = Boolean(inMemoryAccessToken);
        const prevExp = inMemoryExpUnixSec;
        inMemoryAccessToken = null;
        inMemoryExpUnixSec = null;
        return { userId: null, role: null, expUnixSec: prevExp, expired: hadToken && res.status === 401 };
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { user_id?: string; role?: string; exp?: number };
      inMemoryExpUnixSec = typeof json.exp === "number" ? json.exp : inMemoryExpUnixSec;
      return { userId: json.user_id ?? null, role: json.role ?? null, expUnixSec: inMemoryExpUnixSec };
    },

    async signInOperator(email: string, password: string): Promise<RawOperatorSession> {
      const res = await request(
        `${authBase}/auth/v1/token?grant_type=password`,
        {
          method: "POST",
          headers: { apikey: config.supabaseAnonKey },
          body: JSON.stringify({ email, password }),
        },
        false,
      );
      if (!res.ok) {
        throw new Error(`Sign-in rejected: HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        access_token?: string;
        expires_at?: number;
        user?: { id?: string; app_metadata?: { role?: string } };
      };
      const role = json.user?.app_metadata?.role ?? null;
      if (role === "operator" && json.access_token) {
        inMemoryAccessToken = json.access_token;
        inMemoryExpUnixSec = json.expires_at ?? null;
      } else {
        inMemoryAccessToken = null;
        inMemoryExpUnixSec = null;
      }
      return {
        userId: json.user?.id ?? null,
        role,
        expUnixSec: json.expires_at ?? null,
      };
    },

    async signOutOperator(): Promise<void> {
      inMemoryAccessToken = null;
      inMemoryExpUnixSec = null;
    },
  };
}
