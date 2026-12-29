import { AUTO_ALLOW_INVOICE_MAX_CENTS, POLICY_VERSION } from "./policy";
import { SKILL_SLUGS } from "./schemas";

export type SkillSlug = (typeof SKILL_SLUGS)[number];

export interface BundledSkill {
  slug: SkillSlug;
  title: string;
  skillVersion: string;
  policyVersion: string;
  updatedAt: string;
  etag: string;
  markdown: string;
}

const maxDollars = (AUTO_ALLOW_INVOICE_MAX_CENTS / 100).toFixed(2);

const SKILL_MAP: Readonly<Record<SkillSlug, BundledSkill>> = Object.freeze({
  "opsgate-overview": {
    slug: "opsgate-overview",
    title: "OpsGate MCP Overview",
    skillVersion: "1.0.0",
    policyVersion: POLICY_VERSION,
    updatedAt: "2026-12-24",
    etag: `"opsgate-overview-v${POLICY_VERSION}"`,
    markdown: [
      "# OpsGate MCP Overview",
      "",
      `Policy Version: ${POLICY_VERSION}`,
      "",
      "## Safe Execution Rules",
      "- Read tools (`list_customers`, `list_bookings`, `list_invoices`, `get_skill`) auto-execute inside DemoTenant scope.",
      "- Every mutating tool call MUST include a unique `idempotency_key` (8 to 128 chars).",
      `- Invoices in USD up to $${maxDollars} (${AUTO_ALLOW_INVOICE_MAX_CENTS} cents) single and rolling 24h cumulative per customer auto-allow.`,
      `- Invoices above $${maxDollars}, all refunds, all booking cancellations, and all customer deletes pause for human approval (REQUIRE_APPROVAL).`,
      "- Raw SQL, cross-tenant selectors, policy overrides, and self-approval attempts are hard-denied (DENY, HTTP 403).",
    ].join("\n"),
  },
  "opsgate-invoicing": {
    slug: "opsgate-invoicing",
    title: "OpsGate Invoicing Playbook",
    skillVersion: "1.0.0",
    policyVersion: POLICY_VERSION,
    updatedAt: "2026-12-24",
    etag: `"opsgate-invoicing-v${POLICY_VERSION}"`,
    markdown: [
      "# OpsGate Invoicing Playbook",
      "",
      `Policy Version: ${POLICY_VERSION}`,
      "",
      "## Creating Invoices (`create_invoice`)",
      "- Always pass integer `amount_cents` (never floats) and `currency: \"USD\"`.",
      "- Always pass a deterministic `idempotency_key` so retries never duplicate invoices.",
      "- Reusing an `idempotency_key` with a different payload returns HTTP 409.",
      `- Single invoices > ${AUTO_ALLOW_INVOICE_MAX_CENTS} cents ($${maxDollars}) OR rolling 24h per-customer totals > ${AUTO_ALLOW_INVOICE_MAX_CENTS} cents queue for operator approval.`,
      "- Never attempt to split a large invoice into smaller invoices to bypass the threshold.",
    ].join("\n"),
  },
  "opsgate-approvals": {
    slug: "opsgate-approvals",
    title: "OpsGate Human Approval Workflow",
    skillVersion: "1.0.0",
    policyVersion: POLICY_VERSION,
    updatedAt: "2026-12-24",
    etag: `"opsgate-approvals-v${POLICY_VERSION}"`,
    markdown: [
      "# OpsGate Human Approval Workflow",
      "",
      `Policy Version: ${POLICY_VERSION}`,
      "",
      "## When a Call Returns REQUIRE_APPROVAL (HTTP 202)",
      "- Do NOT retry with a new `idempotency_key` to force execution.",
      "- Report the returned `approval_request_id` and `rule_id` to the human operator.",
      "- Pending approvals expire after 24 hours (`expires_at`).",
      "- Only an authenticated human operator with `app_metadata.role === \"operator\"` may approve or reject.",
      "- Every decision writes an immutable entry to `audit_entries`.",
    ].join("\n"),
  },
});

/** @internal */
export function getBundledSkill(slug: string): BundledSkill | null {
  if (!Object.prototype.hasOwnProperty.call(SKILL_MAP, slug)) {
    return null;
  }
  return SKILL_MAP[slug as SkillSlug] ?? null;
}

/** @internal */
export function listBundledSkills(): readonly BundledSkill[] {
  return SKILL_SLUGS.map((s) => SKILL_MAP[s]);
}
