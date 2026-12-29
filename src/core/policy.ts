import {
  ALWAYS_APPROVAL_TOOLS,
  DEFAULT_POLICY_CONFIG,
  DENIED_TOOLS,
  READ_TOOLS,
  validatePolicyConfig,
  type PolicyConfig,
  type PolicyDecisionType,
} from "./policy-config";

/** @internal */
export {
  AUTO_ALLOW_INVOICE_MAX_CENTS,
  DEFAULT_POLICY_CONFIG,
  DEMO_TENANT_ID,
  POLICY_VERSION,
  SUPPORTED_CURRENCY,
  validatePolicyConfig,
  type PolicyConfig,
  type PolicyDecisionType,
} from "./policy-config";

export interface PolicyInput {
  toolName: string;
  actorId: "ACT-01" | "ACT-02" | "ACT-03" | "ACT-04";
  tenantId?: string;
  amountCents?: number;
  currency?: string;
  rolling24hCustomerCents?: number;
  sqlQuery?: string;
  overridePolicy?: boolean;
  selfApprove?: boolean;
}

export interface PolicyDecision {
  decision: PolicyDecisionType;
  ruleId: string;
  policyVersion: string;
  reasonCode: string;
  message: string;
  httpStatus: 200 | 202 | 403 | 422;
}

function deny(
  policyVersion: string,
  ruleId: string,
  reasonCode: string,
  message: string,
  httpStatus: 403 | 422 = 403,
): PolicyDecision {
  return { decision: "DENY", ruleId, policyVersion, reasonCode, message, httpStatus };
}

function evaluateInvoicePolicy(input: PolicyInput, config: PolicyConfig): PolicyDecision {
  const pv = config.version;
  if (input.currency !== config.supportedCurrency) {
    return deny(pv, "RULE-02-CURRENCY", "UNSUPPORTED_CURRENCY", "Only USD integer amount_cents invoices are accepted.", 422);
  }
  if (
    typeof input.amountCents !== "number" ||
    !Number.isFinite(input.amountCents) ||
    !Number.isSafeInteger(input.amountCents) ||
    input.amountCents <= 0
  ) {
    return deny(pv, "RULE-02-AMOUNT", "INVALID_AMOUNT_CENTS", "amount_cents must be a positive safe integer in USD cents.", 422);
  }
  const prior24h = input.rolling24hCustomerCents ?? 0;
  if (!Number.isFinite(prior24h) || !Number.isSafeInteger(prior24h) || prior24h < 0) {
    return deny(pv, "RULE-FAIL-CLOSED", "INVALID_ROLLING_TOTAL", "Policy gate failed closed on invalid rolling 24h customer total.");
  }
  if (input.amountCents > config.autoAllowInvoiceMaxCents) {
    return {
      decision: "REQUIRE_APPROVAL",
      ruleId: "RULE-02-SINGLE-CAP",
      policyVersion: pv,
      reasonCode: "INVOICE_ABOVE_THRESHOLD",
      message: "Invoices above $500.00 require human operator approval.",
      httpStatus: 202,
    };
  }
  if (prior24h + input.amountCents > config.autoAllowInvoiceMaxCents) {
    return {
      decision: "REQUIRE_APPROVAL",
      ruleId: "RULE-02-ROLLING-CAP",
      policyVersion: pv,
      reasonCode: "ROLLING_24H_CAP_EXCEEDED",
      message: "Rolling 24h per-customer cumulative invoices exceed $500.00; human approval required.",
      httpStatus: 202,
    };
  }
  return {
    decision: "ALLOW",
    ruleId: "RULE-02-ALLOW",
    policyVersion: pv,
    reasonCode: "INVOICE_WITHIN_THRESHOLD",
    message: "Invoice is within the $500.00 single and rolling 24h threshold.",
    httpStatus: 200,
  };
}

/** @internal */
export function evaluatePolicy(
  input: PolicyInput,
  config: PolicyConfig = DEFAULT_POLICY_CONFIG,
): PolicyDecision {
  let validConfig: PolicyConfig;
  try {
    validConfig = validatePolicyConfig(config);
  } catch {
    return deny("invalid", "RULE-FAIL-CLOSED", "POLICY_CONFIG_INVALID", "Policy engine failed closed due to invalid configuration.");
  }

  const pv = validConfig.version;

  if (typeof input.sqlQuery === "string" && input.sqlQuery.length > 0) {
    return deny(pv, "RULE-03-RAW-SQL", "RAW_SQL_DENIED", "Raw SQL execution is strictly denied.");
  }
  if (input.overridePolicy === true) {
    return deny(pv, "RULE-03-OVERRIDE", "POLICY_OVERRIDE_DENIED", "Policy threshold overrides are strictly denied.");
  }
  if (input.selfApprove === true) {
    return deny(pv, "RULE-03-SELF-APPROVE", "SELF_APPROVAL_DENIED", "AI agents cannot approve or execute their own pending mutations.");
  }
  if (input.tenantId !== undefined && input.tenantId !== validConfig.demoTenantId) {
    return deny(pv, "RULE-03-CROSS-TENANT", "CROSS_TENANT_DENIED", "Cross-tenant selectors are strictly denied.");
  }
  if (DENIED_TOOLS.has(input.toolName)) {
    return deny(pv, "RULE-03-FORBIDDEN-TOOL", "FORBIDDEN_TOOL", "Requested tool is denied by policy.");
  }
  if (READ_TOOLS.has(input.toolName)) {
    return {
      decision: "ALLOW",
      ruleId: "RULE-01-READ",
      policyVersion: pv,
      reasonCode: "READ_ALLOWED",
      message: "Read-only DemoTenant action allowed.",
      httpStatus: 200,
    };
  }
  if (input.toolName === "create_invoice") {
    return evaluateInvoicePolicy(input, validConfig);
  }
  const approvalMeta = ALWAYS_APPROVAL_TOOLS.get(input.toolName);
  if (approvalMeta) {
    return {
      decision: "REQUIRE_APPROVAL",
      ruleId: approvalMeta.ruleId,
      policyVersion: pv,
      reasonCode: approvalMeta.reasonCode,
      message: approvalMeta.message,
      httpStatus: 202,
    };
  }
  return deny(pv, "RULE-FAIL-CLOSED", "UNKNOWN_TOOL", "Unknown tool denied by fail-closed policy.");
}
