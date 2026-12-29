import * as z from "zod/v4";

export const SKILL_SLUGS = [
  "opsgate-overview",
  "opsgate-invoicing",
  "opsgate-approvals",
] as const;

export const UuidSchema = z.uuid();

export const IdempotencyKeySchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/);

export const TenantIdSchema = z.string().min(1).max(64).optional();

export const ListRecordsInputSchema = z
  .object({
    tenant_id: TenantIdSchema,
    limit: z.number().int().min(1).max(50).default(25),
  })
  .strict();

export const GetSkillInputSchema = z
  .object({
    slug: z.enum(SKILL_SLUGS),
  })
  .strict();

export const CreateInvoiceInputSchema = z
  .object({
    tenant_id: TenantIdSchema,
    customer_id: UuidSchema,
    amount_cents: z.number().int().positive().max(100_000_000),
    currency: z.string().min(3).max(8),
    description: z.string().max(280).default(""),
    idempotency_key: IdempotencyKeySchema,
  })
  .strict();

export const RefundInvoiceInputSchema = z
  .object({
    tenant_id: TenantIdSchema,
    invoice_id: UuidSchema,
    reason: z.string().min(3).max(280),
    idempotency_key: IdempotencyKeySchema,
  })
  .strict();

export const CancelBookingInputSchema = z
  .object({
    tenant_id: TenantIdSchema,
    booking_id: UuidSchema,
    reason: z.string().min(3).max(280),
    idempotency_key: IdempotencyKeySchema,
  })
  .strict();

export const DeleteCustomerInputSchema = z
  .object({
    tenant_id: TenantIdSchema,
    customer_id: UuidSchema,
    reason: z.string().min(3).max(280),
    idempotency_key: IdempotencyKeySchema,
  })
  .strict();

export const ApproveActionBodySchema = z
  .object({
    decision_reason: z.string().max(280).optional(),
  })
  .strict();

export const RejectActionBodySchema = z
  .object({
    decision_reason: z.string().trim().min(1).max(280),
  })
  .strict();

export const KNOWN_TOOL_NAMES = [
  "list_customers",
  "list_bookings",
  "list_invoices",
  "get_skill",
  "create_invoice",
  "refund_invoice",
  "cancel_booking",
  "delete_customer",
] as const;

export const AuditFilterSchema = z
  .object({
    decision: z.enum(["ALLOW", "REQUIRE_APPROVAL", "DENY", "APPROVED", "REJECTED"]).optional(),
    tool_name: z.enum(KNOWN_TOOL_NAMES).optional(),
    request_id: UuidSchema.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(25),
  })
  .strict();

export const JwtClaimsSchema = z
  .object({
    sub: UuidSchema,
    role: z.literal("authenticated"),
    aud: z.union([z.literal("authenticated"), z.array(z.string()).refine((a) => a.includes("authenticated"))]),
    iss: z.string().min(1).max(256),
    exp: z.number().int().positive(),
    app_metadata: z
      .object({
        role: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();
