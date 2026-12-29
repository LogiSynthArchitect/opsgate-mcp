import { computeArgsHash, redactSummary } from "../core/audit";
import { DEMO_TENANT_ID, evaluatePolicy, POLICY_VERSION } from "../core/policy";
import {
  CancelBookingInputSchema,
  CreateInvoiceInputSchema,
  DeleteCustomerInputSchema,
  RefundInvoiceInputSchema,
} from "../core/schemas";
import type { WorkerEnv } from "./env";
import { failClosedAudit, type ToolResult } from "./read-handlers";
import type { OpsGateStore } from "./supabase";

export async function runCreateInvoiceTool(
  rawArgs: unknown,
  env: WorkerEnv,
  store: OpsGateStore,
  requestId: string,
): Promise<ToolResult> {
  if (env.DEMO_TENANT_ID !== DEMO_TENANT_ID) {
    return { httpStatus: 503, body: { error: "SERVER_MISCONFIGURED" } };
  }
  const parsed = CreateInvoiceInputSchema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return { httpStatus: 422, body: { error: "VALIDATION_ERROR", issues: parsed.error.issues } };
  }
  const decision = evaluatePolicy({
    toolName: "create_invoice",
    actorId: "ACT-01",
    tenantId: parsed.data.tenant_id ?? env.DEMO_TENANT_ID,
    amountCents: parsed.data.amount_cents,
    currency: parsed.data.currency,
  });
  const argsHash = await computeArgsHash(env.AUDIT_HASH_PEPPER, { toolName: "create_invoice", args: parsed.data });
  const redacted = redactSummary(parsed.data);

  if (decision.decision === "DENY") {
    const auditErr = await failClosedAudit(store, {
      tenant_id: DEMO_TENANT_ID,
      request_id: requestId,
      actor_id: "ACT-01",
      command_id: "CMD-03",
      event_id: "EVT-03",
      tool_name: "create_invoice",
      decision: "DENY",
      rule_id: decision.ruleId,
      policy_version: decision.policyVersion,
      idempotency_key: parsed.data.idempotency_key,
      args_hash: argsHash,
      summary_redacted: redacted,
    });
    if (auditErr) return auditErr;
    return {
      httpStatus: decision.httpStatus,
      body: { decision: "DENY", rule_id: decision.ruleId, message: decision.message },
    };
  }

  try {
    const res = await store.proposeInvoiceAtomic({
      p_tenant_id: DEMO_TENANT_ID,
      p_customer_id: parsed.data.customer_id,
      p_amount_cents: parsed.data.amount_cents,
      p_description: parsed.data.description,
      p_idempotency_key: parsed.data.idempotency_key,
      p_args_hash: argsHash,
      p_summary_redacted: redacted,
      p_request_id: requestId,
      p_policy_version: POLICY_VERSION,
    });
    const status = typeof res.http_status === "number" ? res.http_status : 500;
    return { httpStatus: status, body: res };
  } catch {
    return {
      httpStatus: 503,
      body: { error: "UPSTREAM_UNAVAILABLE", message: "Database transaction failed closed." },
    };
  }
}

export async function runApprovalRequiredTool(
  toolName: "refund_invoice" | "cancel_booking" | "delete_customer",
  rawArgs: unknown,
  env: WorkerEnv,
  store: OpsGateStore,
  requestId: string,
): Promise<ToolResult> {
  if (env.DEMO_TENANT_ID !== DEMO_TENANT_ID) {
    return { httpStatus: 503, body: { error: "SERVER_MISCONFIGURED" } };
  }
  const schema =
    toolName === "refund_invoice"
      ? RefundInvoiceInputSchema
      : toolName === "cancel_booking"
        ? CancelBookingInputSchema
        : DeleteCustomerInputSchema;
  const parsed = schema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return { httpStatus: 422, body: { error: "VALIDATION_ERROR", issues: parsed.error.issues } };
  }
  const decision = evaluatePolicy({
    toolName,
    actorId: "ACT-01",
    tenantId: parsed.data.tenant_id ?? env.DEMO_TENANT_ID,
  });
  const argsHash = await computeArgsHash(env.AUDIT_HASH_PEPPER, { toolName, args: parsed.data });
  const redacted = redactSummary(parsed.data);

  if (decision.decision === "DENY") {
    const auditErr = await failClosedAudit(store, {
      tenant_id: DEMO_TENANT_ID,
      request_id: requestId,
      actor_id: "ACT-01",
      command_id: "CMD-03",
      event_id: "EVT-03",
      tool_name: toolName,
      decision: "DENY",
      rule_id: decision.ruleId,
      policy_version: decision.policyVersion,
      idempotency_key: parsed.data.idempotency_key,
      args_hash: argsHash,
      summary_redacted: redacted,
    });
    if (auditErr) return auditErr;
    return {
      httpStatus: decision.httpStatus,
      body: { decision: "DENY", rule_id: decision.ruleId, message: decision.message },
    };
  }

  const targetId =
    "invoice_id" in parsed.data
      ? parsed.data.invoice_id
      : "booking_id" in parsed.data
        ? parsed.data.booking_id
        : parsed.data.customer_id;

  // Single atomic SECURITY DEFINER RPC: advisory lock, cross-table idempotency,
  // target existence/state guard, approval_requests insert + audit_entries insert.
  try {
    const res = await store.proposeApprovalAtomic({
      p_tenant_id: DEMO_TENANT_ID,
      p_action_type: toolName,
      p_target_id: targetId,
      p_idempotency_key: parsed.data.idempotency_key,
      p_args_hash: argsHash,
      p_payload_redacted: redacted,
      p_payload_exec: parsed.data,
      p_rule_id: decision.ruleId,
      p_request_id: requestId,
      p_policy_version: POLICY_VERSION,
    });
    const status = typeof res.http_status === "number" ? res.http_status : 500;
    return { httpStatus: status, body: res };
  } catch {
    return {
      httpStatus: 503,
      body: { error: "UPSTREAM_UNAVAILABLE", message: "Database transaction failed closed." },
    };
  }
}
