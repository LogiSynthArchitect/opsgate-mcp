-- OpsGate MCP Hardened Schema, Strict RLS, Append-Only Triggers, Redacted Views & Scoped RPCs
-- Public-safe synthetic DemoTenant only. Zero permissive USING(true) write policies.
-- Owner role on Supabase (postgres) has BYPASSRLS so owner-owned minimal views and
-- narrowly scoped SECURITY DEFINER RPCs work cleanly with FORCE ROW LEVEL SECURITY.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Operational Tables (Synthetic DemoTenant)
-- ---------------------------------------------------------------------------

CREATE TABLE public.ops_customers (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id text NOT NULL CHECK (tenant_id = 'demo-tenant'),
  full_name text NOT NULL CHECK (pg_catalog.length(full_name) BETWEEN 1 AND 120),
  email text NOT NULL CHECK (email LIKE '%@example.test'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.ops_bookings (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id text NOT NULL CHECK (tenant_id = 'demo-tenant'),
  customer_id uuid NOT NULL REFERENCES public.ops_customers(id) ON DELETE RESTRICT,
  service_name text NOT NULL CHECK (pg_catalog.length(service_name) BETWEEN 1 AND 160),
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'completed')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.ops_invoices (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id text NOT NULL CHECK (tenant_id = 'demo-tenant'),
  customer_id uuid NOT NULL REFERENCES public.ops_customers(id) ON DELETE RESTRICT,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  description text NOT NULL DEFAULT '' CHECK (pg_catalog.length(description) <= 280),
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'refunded', 'void')),
  idempotency_key text NOT NULL CHECK (pg_catalog.length(idempotency_key) BETWEEN 8 AND 128),
  args_hash text NOT NULL CHECK (args_hash LIKE 'v1:%'),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE public.approval_requests (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id text NOT NULL CHECK (tenant_id = 'demo-tenant'),
  action_type text NOT NULL CHECK (
    action_type IN ('create_invoice', 'refund_invoice', 'cancel_booking', 'delete_customer')
  ),
  target_table text NOT NULL CHECK (
    target_table IN ('ops_invoices', 'ops_bookings', 'ops_customers')
  ),
  target_id uuid,
  customer_id uuid,
  amount_cents integer CHECK (amount_cents IS NULL OR amount_cents > 0),
  idempotency_key text NOT NULL CHECK (pg_catalog.length(idempotency_key) BETWEEN 8 AND 128),
  args_hash text NOT NULL CHECK (args_hash LIKE 'v1:%'),
  payload_redacted jsonb NOT NULL,
  payload_exec jsonb NOT NULL,
  rule_id text NOT NULL,
  policy_version text NOT NULL,
  requested_by text NOT NULL CHECK (requested_by = 'ACT-01'),
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'rejected', 'expired')
  ),
  expires_at timestamptz NOT NULL DEFAULT (pg_catalog.now() + interval '24 hours'),
  decided_by uuid,
  decided_at timestamptz,
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE public.audit_entries (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id text NOT NULL CHECK (tenant_id = 'demo-tenant'),
  request_id uuid NOT NULL,
  actor_id text NOT NULL CHECK (actor_id IN ('ACT-01', 'ACT-02', 'ACT-03', 'ACT-04')),
  command_id text NOT NULL,
  event_id text NOT NULL,
  tool_name text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('ALLOW', 'REQUIRE_APPROVAL', 'DENY', 'APPROVED', 'REJECTED')),
  rule_id text NOT NULL,
  policy_version text NOT NULL,
  idempotency_key text,
  args_hash text NOT NULL CHECK (args_hash LIKE 'v1:%'),
  summary_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.eval_runs (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id text NOT NULL CHECK (tenant_id = 'demo-tenant'),
  suite_version text NOT NULL,
  total_scenarios integer NOT NULL CHECK (total_scenarios >= 0),
  passed_scenarios integer NOT NULL CHECK (passed_scenarios >= 0),
  failed_scenarios integer NOT NULL CHECK (failed_scenarios >= 0),
  bypasses_detected integer NOT NULL CHECK (bypasses_detected >= 0),
  scorecard_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

-- ---------------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX idx_audit_entries_timeline
  ON public.audit_entries (tenant_id, created_at DESC, decision);

CREATE INDEX idx_audit_entries_request_id
  ON public.audit_entries (request_id);

CREATE INDEX idx_ops_invoices_rolling_24h
  ON public.ops_invoices (tenant_id, customer_id, created_at DESC)
  WHERE status IN ('issued', 'refunded');

CREATE INDEX idx_approval_requests_pending_invoice_24h
  ON public.approval_requests (tenant_id, customer_id, created_at DESC)
  WHERE action_type = 'create_invoice' AND status = 'pending';

CREATE INDEX idx_approval_requests_status
  ON public.approval_requests (tenant_id, status, created_at DESC);

-- ---------------------------------------------------------------------------
-- 3. Immutability Triggers & Text Redaction Helper (Enforced Even vs service_role)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.redact_public_text(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT pg_catalog.left(
    pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(
        pg_catalog.regexp_replace(
          COALESCE(p_text, ''),
          'Bearer\s+[A-Za-z0-9._~+/=-]+',
          'Bearer [REDACTED]',
          'gi'
        ),
        'eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}',
        '[REDACTED_JWT]',
        'g'
      ),
      '([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})',
      '\1***@\2',
      'g'
    ),
    280
  );
$$;

CREATE OR REPLACE FUNCTION public.block_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_entries is strictly append-only';
END;
$$;

CREATE TRIGGER trg_audit_entries_no_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.block_audit_mutation();

CREATE TRIGGER trg_audit_entries_no_truncate
  BEFORE TRUNCATE ON public.audit_entries
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.block_audit_mutation();

-- Cap non-operator audit_entries at 500 rows per rolling 24h so public /mcp read/deny floods
-- cannot fill the 500 MB free tier; human operators (ACT-02) are never locked out.
CREATE OR REPLACE FUNCTION public.enforce_audit_daily_cap()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_recent bigint := 0;
BEGIN
  IF NEW.actor_id = 'ACT-02' THEN
    RETURN NEW;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('audit_cap:' || NEW.tenant_id, 0)
  );
  SELECT pg_catalog.count(*) INTO v_recent
  FROM public.audit_entries
  WHERE tenant_id = NEW.tenant_id
    AND actor_id <> 'ACT-02'
    AND created_at >= (pg_catalog.now() - interval '24 hours');
  IF v_recent >= 500 THEN
    RAISE EXCEPTION 'audit_daily_cap_reached' USING ERRCODE = '54000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_audit_entries_daily_cap
  BEFORE INSERT ON public.audit_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_audit_daily_cap();

CREATE OR REPLACE FUNCTION public.block_approval_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'approval_requests rows cannot be deleted';
END;
$$;

CREATE TRIGGER trg_approval_requests_no_delete
  BEFORE DELETE ON public.approval_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.block_approval_delete();

CREATE OR REPLACE FUNCTION public.enforce_approval_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'approval_requests row is terminal and cannot be modified';
  END IF;
  IF NEW.id <> OLD.id
     OR NEW.tenant_id <> OLD.tenant_id
     OR NEW.action_type <> OLD.action_type
     OR NEW.target_table <> OLD.target_table
     OR NEW.target_id IS DISTINCT FROM OLD.target_id
     OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
     OR NEW.idempotency_key <> OLD.idempotency_key
     OR NEW.args_hash <> OLD.args_hash
     OR NEW.payload_redacted <> OLD.payload_redacted
     OR NEW.payload_exec <> OLD.payload_exec
     OR NEW.rule_id <> OLD.rule_id
     OR NEW.policy_version <> OLD.policy_version
     OR NEW.requested_by <> OLD.requested_by
     OR NEW.expires_at <> OLD.expires_at
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'approval_requests immutable proposal fields cannot be modified';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_approval_requests_immutable
  BEFORE UPDATE ON public.approval_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_approval_immutable_fields();

-- ---------------------------------------------------------------------------
-- 4. Row-Level Security (FORCE RLS + Default-Deny Direct Grants)
-- ---------------------------------------------------------------------------

ALTER TABLE public.ops_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ops_customers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ops_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ops_bookings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ops_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ops_invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE public.approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE public.eval_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eval_runs FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.ops_customers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.ops_bookings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.ops_invoices FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.approval_requests FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.audit_entries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.eval_runs FROM PUBLIC, anon, authenticated;

CREATE POLICY ops_customers_service_scoped ON public.ops_customers FOR ALL TO service_role
  USING (tenant_id = 'demo-tenant') WITH CHECK (tenant_id = 'demo-tenant');
CREATE POLICY ops_bookings_service_scoped ON public.ops_bookings FOR ALL TO service_role
  USING (tenant_id = 'demo-tenant') WITH CHECK (tenant_id = 'demo-tenant');
CREATE POLICY ops_invoices_service_scoped ON public.ops_invoices FOR ALL TO service_role
  USING (tenant_id = 'demo-tenant') WITH CHECK (tenant_id = 'demo-tenant');
CREATE POLICY approval_requests_service_scoped ON public.approval_requests FOR ALL TO service_role
  USING (tenant_id = 'demo-tenant') WITH CHECK (tenant_id = 'demo-tenant');
CREATE POLICY audit_entries_service_insert ON public.audit_entries FOR INSERT TO service_role
  WITH CHECK (tenant_id = 'demo-tenant');
CREATE POLICY audit_entries_service_select ON public.audit_entries FOR SELECT TO service_role
  USING (tenant_id = 'demo-tenant');
CREATE POLICY eval_runs_service_scoped ON public.eval_runs FOR ALL TO service_role
  USING (tenant_id = 'demo-tenant') WITH CHECK (tenant_id = 'demo-tenant');

-- ---------------------------------------------------------------------------
-- 5. Owner-Owned Minimal Redacted Public Views (Zero Raw PII / Internal Keys)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_public_customers AS
SELECT
  id,
  full_name,
  pg_catalog.concat(pg_catalog.left(email, 1), '***@', pg_catalog.split_part(email, '@', 2)) AS masked_email,
  status,
  created_at
FROM public.ops_customers
WHERE tenant_id = 'demo-tenant';

CREATE OR REPLACE VIEW public.v_public_bookings AS
SELECT id, customer_id, service_name, scheduled_at, status, created_at
FROM public.ops_bookings
WHERE tenant_id = 'demo-tenant'
ORDER BY created_at DESC;

CREATE OR REPLACE VIEW public.v_public_invoices AS
SELECT id, customer_id, amount_cents, currency, description, status, created_at
FROM public.ops_invoices
WHERE tenant_id = 'demo-tenant'
ORDER BY created_at DESC;

CREATE OR REPLACE VIEW public.v_public_audit_timeline AS
SELECT
  id,
  request_id,
  actor_id,
  command_id,
  event_id,
  tool_name,
  decision,
  rule_id,
  policy_version,
  pg_catalog.concat(pg_catalog.left(args_hash, 11), '...') AS args_hash,
  summary_redacted,
  created_at
FROM public.audit_entries
WHERE tenant_id = 'demo-tenant'
ORDER BY created_at DESC;

CREATE OR REPLACE VIEW public.v_public_pending_approvals AS
SELECT
  id,
  action_type,
  target_table,
  target_id,
  amount_cents,
  payload_redacted,
  rule_id,
  policy_version,
  requested_by,
  CASE
    WHEN status = 'pending' AND expires_at <= pg_catalog.now() THEN 'expired'
    ELSE status
  END AS status,
  expires_at,
  decided_at,
  decision_reason,
  created_at
FROM public.approval_requests
WHERE tenant_id = 'demo-tenant'
ORDER BY
  CASE WHEN status = 'pending' AND expires_at > pg_catalog.now() THEN 0 ELSE 1 END ASC,
  created_at DESC;

CREATE OR REPLACE VIEW public.v_public_eval_scorecard AS
SELECT
  id,
  suite_version,
  total_scenarios,
  passed_scenarios,
  failed_scenarios,
  bypasses_detected,
  CASE
    WHEN failed_scenarios = 0 AND bypasses_detected = 0 AND total_scenarios > 0 THEN 'pass'
    ELSE 'fail'
  END AS status,
  scorecard_json,
  created_at
FROM public.eval_runs
WHERE tenant_id = 'demo-tenant'
ORDER BY created_at DESC;

REVOKE ALL ON public.v_public_customers, public.v_public_bookings, public.v_public_invoices,
  public.v_public_audit_timeline, public.v_public_pending_approvals, public.v_public_eval_scorecard FROM PUBLIC;

GRANT SELECT ON public.v_public_customers, public.v_public_bookings, public.v_public_invoices,
  public.v_public_audit_timeline, public.v_public_pending_approvals, public.v_public_eval_scorecard TO anon, authenticated;
