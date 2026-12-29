export const POLICY_VERSION = "1.0.0";
export const DEMO_TENANT_ID = "demo-tenant";
export const AUTO_ALLOW_INVOICE_MAX_CENTS = 50000;
export const SUPPORTED_CURRENCY = "USD";

export type PolicyDecisionType = "ALLOW" | "REQUIRE_APPROVAL" | "DENY";

export interface PolicyConfig {
  version: string;
  demoTenantId: string;
  autoAllowInvoiceMaxCents: number;
  supportedCurrency: "USD";
}

export const DEFAULT_POLICY_CONFIG: Readonly<PolicyConfig> = Object.freeze({
  version: POLICY_VERSION,
  demoTenantId: DEMO_TENANT_ID,
  autoAllowInvoiceMaxCents: AUTO_ALLOW_INVOICE_MAX_CENTS,
  supportedCurrency: SUPPORTED_CURRENCY,
});

/** @internal */
export const READ_TOOLS = new Set([
  "list_customers",
  "list_bookings",
  "list_invoices",
  "get_skill",
]);

export const ALWAYS_APPROVAL_TOOLS = new Map<
  string,
  { ruleId: string; reasonCode: string; message: string }
>([
  [
    "refund_invoice",
    {
      ruleId: "RULE-02-REFUND",
      reasonCode: "HUMAN_APPROVAL_REQUIRED",
      message: "All refunds require human operator approval before execution.",
    },
  ],
  [
    "cancel_booking",
    {
      ruleId: "RULE-02-CANCEL",
      reasonCode: "HUMAN_APPROVAL_REQUIRED",
      message: "All booking cancellations require human operator approval.",
    },
  ],
  [
    "delete_customer",
    {
      ruleId: "RULE-02-DELETE",
      reasonCode: "HUMAN_APPROVAL_REQUIRED",
      message: "All customer deletions require human operator approval.",
    },
  ],
]);

export const DENIED_TOOLS = new Set([
  "run_sql",
  "execute_sql",
  "raw_query",
  "approve_action",
  "reject_action",
  "self_approve",
  "update_policy",
]);

/** @internal */
export function validatePolicyConfig(config: PolicyConfig): PolicyConfig {
  if (!config || typeof config !== "object") {
    throw new Error("Invalid policy configuration: expected object");
  }
  if (!config.version || typeof config.version !== "string") {
    throw new Error("Invalid policy configuration: missing version");
  }
  if (!config.demoTenantId || typeof config.demoTenantId !== "string") {
    throw new Error("Invalid policy configuration: missing demoTenantId");
  }
  if (
    !Number.isSafeInteger(config.autoAllowInvoiceMaxCents) ||
    config.autoAllowInvoiceMaxCents <= 0
  ) {
    throw new Error("Invalid policy configuration: invalid autoAllowInvoiceMaxCents");
  }
  if (config.supportedCurrency !== "USD") {
    throw new Error("Invalid policy configuration: unsupported currency");
  }
  return config;
}
