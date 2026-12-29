export const SUPABASE_TIMEOUT_MS = 5000;

export interface AuditInsertPayload {
  tenant_id: string;
  request_id: string;
  actor_id: "ACT-01" | "ACT-02" | "ACT-03" | "ACT-04";
  command_id: string;
  event_id: string;
  tool_name: string;
  decision: "ALLOW" | "REQUIRE_APPROVAL" | "DENY" | "APPROVED" | "REJECTED";
  rule_id: string;
  policy_version: string;
  idempotency_key: string | null;
  args_hash: string;
  summary_redacted: unknown;
}

export type PublicViewName =
  | "v_public_customers"
  | "v_public_bookings"
  | "v_public_invoices"
  | "v_public_audit_timeline"
  | "v_public_pending_approvals"
  | "v_public_eval_scorecard";

export interface OpsGateStore {
  insertAudit(entry: AuditInsertPayload): Promise<void>;
  listPublicView(
    view: PublicViewName,
    limit: number,
    filters?: Record<string, string>,
  ): Promise<unknown[]>;
  proposeInvoiceAtomic(params: {
    p_tenant_id: string;
    p_customer_id: string;
    p_amount_cents: number;
    p_description: string;
    p_idempotency_key: string;
    p_args_hash: string;
    p_summary_redacted: unknown;
    p_request_id: string;
    p_policy_version: string;
  }): Promise<Record<string, unknown>>;
  proposeApprovalAtomic(params: {
    p_tenant_id: string;
    p_action_type: "refund_invoice" | "cancel_booking" | "delete_customer";
    p_target_id: string;
    p_idempotency_key: string;
    p_args_hash: string;
    p_payload_redacted: unknown;
    p_payload_exec: unknown;
    p_rule_id: string;
    p_request_id: string;
    p_policy_version: string;
  }): Promise<Record<string, unknown>>;
  approvePendingAction(
    operatorJwt: string,
    requestId: string,
    decisionReason: string | null,
    traceId: string,
  ): Promise<Record<string, unknown>>;
  rejectPendingAction(
    operatorJwt: string,
    requestId: string,
    decisionReason: string,
    traceId: string,
  ): Promise<Record<string, unknown>>;
}

export interface SupabaseClientConfig {
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const ALLOWED_VIEWS = new Set<string>([
  "v_public_customers",
  "v_public_bookings",
  "v_public_invoices",
  "v_public_audit_timeline",
  "v_public_pending_approvals",
  "v_public_eval_scorecard",
]);

const ALLOWED_AUDIT_FILTERS = new Set(["decision", "tool_name", "request_id"]);
const ALLOWED_APPROVAL_FILTERS = new Set(["status"]);

export function createSupabaseStore(config: SupabaseClientConfig): OpsGateStore {
  const baseUrl = config.supabaseUrl.replace(/\/+$/, "");
  const doFetch = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? SUPABASE_TIMEOUT_MS;

  async function requestJson(
    path: string,
    init: RequestInit,
    bearerKey: string,
    apiKey: string,
  ): Promise<unknown> {
    const res = await doFetch(`${baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "Content-Type": "application/json",
        apikey: apiKey,
        Authorization: `Bearer ${bearerKey}`,
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) {
      throw new Error(`Supabase upstream error: HTTP ${res.status}`);
    }
    if (res.status === 204) {
      return null;
    }
    return res.json();
  }

  return {
    async insertAudit(entry) {
      await requestJson(
        "/rest/v1/audit_entries",
        {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify(entry),
        },
        config.serviceRoleKey,
        config.serviceRoleKey,
      );
    },

    async listPublicView(view, limit, filters = {}) {
      if (!ALLOWED_VIEWS.has(view)) {
        throw new Error("Disallowed view");
      }
      const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
      const params = new URLSearchParams({ select: "*", limit: String(safeLimit) });
      for (const [k, v] of Object.entries(filters)) {
        if (view === "v_public_audit_timeline" && ALLOWED_AUDIT_FILTERS.has(k) && v) {
          params.set(k, `eq.${v}`);
        } else if (view === "v_public_pending_approvals" && ALLOWED_APPROVAL_FILTERS.has(k) && v) {
          params.set(k, `eq.${v}`);
        }
      }
      const data = await requestJson(
        `/rest/v1/${view}?${params.toString()}`,
        { method: "GET" },
        config.anonKey,
        config.anonKey,
      );
      return Array.isArray(data) ? data : [];
    },

    async proposeInvoiceAtomic(params) {
      const data = await requestJson(
        "/rest/v1/rpc/propose_invoice_atomic",
        { method: "POST", body: JSON.stringify(params) },
        config.serviceRoleKey,
        config.serviceRoleKey,
      );
      return (data ?? {}) as Record<string, unknown>;
    },

    async proposeApprovalAtomic(params) {
      const data = await requestJson(
        "/rest/v1/rpc/propose_approval_atomic",
        { method: "POST", body: JSON.stringify(params) },
        config.serviceRoleKey,
        config.serviceRoleKey,
      );
      return (data ?? {}) as Record<string, unknown>;
    },

    async approvePendingAction(operatorJwt, requestId, decisionReason, traceId) {
      const data = await requestJson(
        "/rest/v1/rpc/approve_pending_action",
        {
          method: "POST",
          body: JSON.stringify({
            p_request_id: requestId,
            p_decision_reason: decisionReason ?? "",
            p_trace_id: traceId,
          }),
        },
        operatorJwt,
        config.anonKey,
      );
      return (data ?? {}) as Record<string, unknown>;
    },

    async rejectPendingAction(operatorJwt, requestId, decisionReason, traceId) {
      const data = await requestJson(
        "/rest/v1/rpc/reject_pending_action",
        {
          method: "POST",
          body: JSON.stringify({
            p_request_id: requestId,
            p_decision_reason: decisionReason,
            p_trace_id: traceId,
          }),
        },
        operatorJwt,
        config.anonKey,
      );
      return (data ?? {}) as Record<string, unknown>;
    },
  };
}
