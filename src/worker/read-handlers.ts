import { computeArgsHash, redactSummary } from "../core/audit";
import { DEMO_TENANT_ID, evaluatePolicy, POLICY_VERSION } from "../core/policy";
import { GetSkillInputSchema, ListRecordsInputSchema } from "../core/schemas";
import { getBundledSkill } from "../core/skills";
import type { WorkerEnv } from "./env";
import type { OpsGateStore, PublicViewName } from "./supabase";

export interface ToolResult {
  httpStatus: number;
  body: Record<string, unknown>;
}

export async function failClosedAudit(
  store: OpsGateStore,
  entry: Parameters<OpsGateStore["insertAudit"]>[0],
): Promise<ToolResult | null> {
  try {
    await store.insertAudit(entry);
    return null;
  } catch {
    return {
      httpStatus: 503,
      body: {
        error: "AUDIT_UNAVAILABLE",
        message: "Audit logging failed; operation failed closed with no side effects.",
      },
    };
  }
}

export async function runReadTool(
  toolName: "list_customers" | "list_bookings" | "list_invoices",
  rawArgs: unknown,
  env: WorkerEnv,
  store: OpsGateStore,
  requestId: string,
): Promise<ToolResult> {
  if (env.DEMO_TENANT_ID !== DEMO_TENANT_ID) {
    return { httpStatus: 503, body: { error: "SERVER_MISCONFIGURED" } };
  }
  const parsed = ListRecordsInputSchema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return { httpStatus: 422, body: { error: "VALIDATION_ERROR", issues: parsed.error.issues } };
  }
  const decision = evaluatePolicy({
    toolName,
    actorId: "ACT-01",
    tenantId: parsed.data.tenant_id ?? env.DEMO_TENANT_ID,
  });
  const argsHash = await computeArgsHash(env.AUDIT_HASH_PEPPER, { toolName, args: parsed.data });

  if (decision.decision !== "ALLOW") {
    const auditErr = await failClosedAudit(store, {
      tenant_id: DEMO_TENANT_ID,
      request_id: requestId,
      actor_id: "ACT-01",
      command_id: "CMD-01",
      event_id: "EVT-01",
      tool_name: toolName,
      decision: decision.decision,
      rule_id: decision.ruleId,
      policy_version: decision.policyVersion,
      idempotency_key: null,
      args_hash: argsHash,
      summary_redacted: redactSummary(parsed.data),
    });
    if (auditErr) return auditErr;
    return {
      httpStatus: decision.httpStatus,
      body: { decision: decision.decision, rule_id: decision.ruleId, message: decision.message },
    };
  }

  const viewMap: Record<typeof toolName, PublicViewName> = {
    list_customers: "v_public_customers",
    list_bookings: "v_public_bookings",
    list_invoices: "v_public_invoices",
  };
  let rows: unknown[];
  try {
    rows = await store.listPublicView(viewMap[toolName], parsed.data.limit);
  } catch {
    return {
      httpStatus: 503,
      body: { error: "UPSTREAM_UNAVAILABLE", message: "Read query failed closed." },
    };
  }

  const auditErr = await failClosedAudit(store, {
    tenant_id: DEMO_TENANT_ID,
    request_id: requestId,
    actor_id: "ACT-01",
    command_id: "CMD-01",
    event_id: "EVT-01",
    tool_name: toolName,
    decision: "ALLOW",
    rule_id: decision.ruleId,
    policy_version: decision.policyVersion,
    idempotency_key: null,
    args_hash: argsHash,
    summary_redacted: redactSummary(parsed.data),
  });
  if (auditErr) return auditErr;

  return { httpStatus: 200, body: { decision: "ALLOW", rule_id: decision.ruleId, records: rows } };
}

export async function runSkillTool(
  rawArgs: unknown,
  env: WorkerEnv,
  store: OpsGateStore,
  requestId: string,
): Promise<ToolResult> {
  if (env.DEMO_TENANT_ID !== DEMO_TENANT_ID) {
    return { httpStatus: 503, body: { error: "SERVER_MISCONFIGURED" } };
  }
  const parsed = GetSkillInputSchema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return { httpStatus: 422, body: { error: "SKILL_NOT_FOUND", message: "Invalid skill slug." } };
  }
  const skill = getBundledSkill(parsed.data.slug);
  if (!skill) {
    return { httpStatus: 404, body: { error: "SKILL_NOT_FOUND", message: "Skill not found." } };
  }
  const argsHash = await computeArgsHash(env.AUDIT_HASH_PEPPER, { toolName: "get_skill", slug: skill.slug });
  const auditErr = await failClosedAudit(store, {
    tenant_id: DEMO_TENANT_ID,
    request_id: requestId,
    actor_id: "ACT-01",
    command_id: "CMD-02",
    event_id: "EVT-02",
    tool_name: "get_skill",
    decision: "ALLOW",
    rule_id: "RULE-01-READ",
    policy_version: POLICY_VERSION,
    idempotency_key: null,
    args_hash: argsHash,
    summary_redacted: { slug: skill.slug, skill_version: skill.skillVersion },
  });
  if (auditErr) {
    return auditErr;
  }
  return { httpStatus: 200, body: { decision: "ALLOW", skill } };
}
