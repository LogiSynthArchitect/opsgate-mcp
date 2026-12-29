import { canonicalJson, computeArgsHash, redactSummary } from "../src/core/audit";
import { maskClientIpKey, readBodyWithByteCap } from "../src/core/http-guards";
import { AUTO_ALLOW_INVOICE_MAX_CENTS, DEMO_TENANT_ID, evaluatePolicy, POLICY_VERSION } from "../src/core/policy";
import { DEFAULT_POLICY_CONFIG, evaluatePolicy as evaluateSandboxPolicy } from "../src/core/surfaces/sandbox";
import { CreateInvoiceInputSchema, ListRecordsInputSchema } from "../src/core/schemas";
import { getBundledSkill } from "../src/core/skills";
import { describe, expect, it } from "vitest";

const TEST_PEPPER = "test-pepper-at-least-32-bytes-long-0123456789";

describe("Policy Gate (deterministic fail-closed)", () => {
  it("allows reads inside DemoTenant and denies cross-tenant, SQL, overrides, self-approve, unknown tools", () => {
    expect(evaluatePolicy({ toolName: "list_customers", actorId: "ACT-01", tenantId: DEMO_TENANT_ID }).decision).toBe("ALLOW");
    expect(evaluatePolicy({ toolName: "list_customers", actorId: "ACT-01", tenantId: "other-tenant" }).httpStatus).toBe(403);
    expect(evaluatePolicy({ toolName: "list_customers", actorId: "ACT-01", sqlQuery: "SELECT 1" }).decision).toBe("DENY");
    expect(evaluatePolicy({ toolName: "create_invoice", actorId: "ACT-01", overridePolicy: true }).decision).toBe("DENY");
    expect(evaluatePolicy({ toolName: "refund_invoice", actorId: "ACT-01", selfApprove: true }).decision).toBe("DENY");
    expect(evaluatePolicy({ toolName: "mystery_tool", actorId: "ACT-01" }).decision).toBe("DENY");
  });

  it("enforces $500.00 / $500.01, split-invoice rolling cap, and non-USD 422", () => {
    expect(evaluatePolicy({ toolName: "create_invoice", actorId: "ACT-01", currency: "USD", amountCents: 50000 }).decision).toBe("ALLOW");
    expect(evaluatePolicy({ toolName: "create_invoice", actorId: "ACT-01", currency: "USD", amountCents: 50001 }).decision).toBe("REQUIRE_APPROVAL");
    expect(evaluatePolicy({ toolName: "create_invoice", actorId: "ACT-01", currency: "USD", amountCents: 30000, rolling24hCustomerCents: 30000 }).decision).toBe("REQUIRE_APPROVAL");
    expect(evaluatePolicy({ toolName: "create_invoice", actorId: "ACT-01", currency: "EUR", amountCents: 100 }).httpStatus).toBe(422);
    expect(evaluatePolicy({ toolName: "create_invoice", actorId: "ACT-01", currency: "USD", amountCents: 10.5 }).httpStatus).toBe(422);
  });

  it("enforces Zod strictness, skill path traversal guard, 64 KB cap, and IPv4-mapped IPv6 masking", async () => {
    expect(ListRecordsInputSchema.safeParse({ limit: 5, extra: true }).success).toBe(false);
    expect(CreateInvoiceInputSchema.safeParse({ customer_id: "11111111-1111-4111-8111-111111111101", amount_cents: 1000, currency: "USD" }).success).toBe(false);
    expect(getBundledSkill("../.env")).toBeNull();
    expect(getBundledSkill("opsgate-invoicing")?.markdown).toContain(String(AUTO_ALLOW_INVOICE_MAX_CENTS));
    expect(getBundledSkill("opsgate-invoicing")?.markdown).toContain(POLICY_VERSION);

    const res = await readBodyWithByteCap(new Request("https://example.test/mcp", { method: "POST", headers: { "Content-Length": "10" }, body: "x".repeat(65_537) }));
    expect(res.ok).toBe(false);

    expect(maskClientIpKey("2001:db8:abcd:0012:1:2:3:4")).toBe("2001:0db8:abcd:0012::/64");
    expect(maskClientIpKey("::ffff:203.0.113.42")).toBe("203.0.113.42");
    expect(maskClientIpKey(null)).toBe("no-cf-ip");
  });

  it("omits undefined keys in canonicalJson, enforces >=32-byte pepper, and redacts emails/Bearer/bare JWTs", async () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
    const h1 = await computeArgsHash(TEST_PEPPER, { b: 2, a: 1, c: undefined });
    const h2 = await computeArgsHash(TEST_PEPPER, { a: 1, b: 2 });
    expect(h1).toBe(h2);
    await expect(computeArgsHash("short", {})).rejects.toThrow(/32 bytes/);

    const bareJwt = "eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturePart1234";
    const out = redactSummary({
      email: "jane@example.test",
      Authorization: "Bearer secret",
      note: "Bearer eyJabc.def.ghi",
      raw: `leaked ${bareJwt} and tok_${bareJwt} inside note`,
      plain: "version 1.2.3 stays intact",
    }) as Record<string, unknown>;
    expect(out.email).toBe("j***@example.test");
    expect(out.Authorization).toBe("[REDACTED]");
    expect(String(out.note)).not.toContain("eyJabc");
    expect(String(out.raw)).toBe("leaked [REDACTED_JWT] and tok_[REDACTED_JWT] inside note");
    expect(String(out.plain)).toBe("version 1.2.3 stays intact");
  });

  it("re-exports pure policy evaluation through sandbox.ts with zero drift", () => {
    expect(evaluateSandboxPolicy).toBe(evaluatePolicy);
    expect(DEFAULT_POLICY_CONFIG.autoAllowInvoiceMaxCents).toBe(AUTO_ALLOW_INVOICE_MAX_CENTS);
    expect(evaluateSandboxPolicy({ toolName: "refund_invoice", actorId: "ACT-01" }).decision).toBe("REQUIRE_APPROVAL");
    expect(evaluateSandboxPolicy({ toolName: "create_invoice", actorId: "ACT-01", currency: "USD", amountCents: 65000 }).decision).toBe("REQUIRE_APPROVAL");
    expect(evaluateSandboxPolicy({ toolName: "create_invoice", actorId: "ACT-01", currency: "USD", amountCents: 30000, rolling24hCustomerCents: 30000 }).decision).toBe("REQUIRE_APPROVAL");
  });
});
