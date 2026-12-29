-- OpsGate MCP Narrowly Scoped Atomic SECURITY DEFINER RPCs (SET search_path = '')

-- 1. Atomic invoice proposal with bigint rolling sums (prevents int4 overflow DoS),
--    per-(tenant, customer) advisory lock, cross-table idempotency, and audit logging.
CREATE OR REPLACE FUNCTION public.propose_invoice_atomic(
  p_tenant_id text,
  p_customer_id uuid,
  p_amount_cents integer,
  p_description text,
  p_idempotency_key text,
  p_args_hash text,
  p_summary_redacted jsonb,
  p_request_id uuid,
  p_policy_version text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_inv public.ops_invoices%ROWTYPE;
  v_existing_req public.approval_requests%ROWTYPE;
  v_rolling_issued bigint := 0;
  v_rolling_pending bigint := 0;
  v_rolling_total bigint := 0;
  v_daily_writes bigint := 0;
  v_open_pending bigint := 0;
  v_customer_exists boolean := false;
  v_new_id uuid;
  v_safe_desc text;
BEGIN
  IF p_tenant_id <> 'demo-tenant' THEN
    RAISE EXCEPTION 'cross_tenant_denied' USING ERRCODE = '42501';
  END IF;
  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'invalid_amount_cents' USING ERRCODE = '22023';
  END IF;
  IF p_args_hash IS NULL OR p_args_hash NOT LIKE 'v1:%' THEN
    RAISE EXCEPTION 'invalid_args_hash' USING ERRCODE = '22023';
  END IF;

  v_safe_desc := public.redact_public_text(p_description);

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_tenant_id || ':' || p_customer_id::text, 0)
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('idem:' || p_tenant_id || ':' || p_idempotency_key, 0)
  );

  SELECT EXISTS (
    SELECT 1 FROM public.ops_customers
    WHERE tenant_id = p_tenant_id AND id = p_customer_id AND status = 'active'
  ) INTO v_customer_exists;

  IF NOT v_customer_exists THEN
    INSERT INTO public.audit_entries (
      tenant_id, request_id, actor_id, command_id, event_id, tool_name,
      decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
    ) VALUES (
      p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', 'create_invoice',
      'DENY', 'RULE-02-TARGET', p_policy_version, p_idempotency_key, p_args_hash, p_summary_redacted
    );
    RETURN pg_catalog.jsonb_build_object(
      'status', 'not_found',
      'http_status', 404,
      'message', 'Customer not found or archived'
    );
  END IF;

  SELECT * INTO v_existing_inv
  FROM public.ops_invoices
  WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing_inv.args_hash <> p_args_hash THEN
      INSERT INTO public.audit_entries (
        tenant_id, request_id, actor_id, command_id, event_id, tool_name,
        decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
      ) VALUES (
        p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', 'create_invoice',
        'DENY', 'RULE-05-CONFLICT', p_policy_version, p_idempotency_key, p_args_hash, p_summary_redacted
      );
      RETURN pg_catalog.jsonb_build_object(
        'status', 'idempotency_conflict',
        'http_status', 409,
        'message', 'idempotency_key reused with different payload'
      );
    END IF;
    RETURN pg_catalog.jsonb_build_object(
      'status', 'replayed',
      'decision', 'ALLOW',
      'http_status', 200,
      'invoice_id', v_existing_inv.id
    );
  END IF;

  SELECT * INTO v_existing_req
  FROM public.approval_requests
  WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing_req.args_hash <> p_args_hash THEN
      INSERT INTO public.audit_entries (
        tenant_id, request_id, actor_id, command_id, event_id, tool_name,
        decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
      ) VALUES (
        p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', 'create_invoice',
        'DENY', 'RULE-05-CONFLICT', p_policy_version, p_idempotency_key, p_args_hash, p_summary_redacted
      );
      RETURN pg_catalog.jsonb_build_object(
        'status', 'idempotency_conflict',
        'http_status', 409,
        'message', 'idempotency_key reused with different payload'
      );
    END IF;
    RETURN pg_catalog.jsonb_build_object(
      'status', 'replayed',
      'decision', 'REQUIRE_APPROVAL',
      'approval_status', CASE WHEN v_existing_req.status = 'pending' AND v_existing_req.expires_at <= pg_catalog.now() THEN 'expired' ELSE v_existing_req.status END,
      'http_status', 202,
      'approval_request_id', v_existing_req.id
    );
  END IF;

  -- Serialize tenant-wide demo caps (lock order: customer -> idem -> cap) after idempotency checks.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('cap:' || p_tenant_id, 0)
  );

  SELECT (
    (SELECT pg_catalog.count(*) FROM public.ops_invoices
     WHERE tenant_id = p_tenant_id AND created_at >= (pg_catalog.now() - interval '24 hours'))
    +
    (SELECT pg_catalog.count(*) FROM public.approval_requests
     WHERE tenant_id = p_tenant_id AND created_at >= (pg_catalog.now() - interval '24 hours'))
  ) INTO v_daily_writes;

  IF v_daily_writes >= 100 THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'daily_write_cap_reached',
      'http_status', 429,
      'message', 'Daily demo write limit (100) reached; try again later.'
    );
  END IF;

  SELECT COALESCE(pg_catalog.sum(amount_cents), 0)::bigint INTO v_rolling_issued
  FROM public.ops_invoices
  WHERE tenant_id = p_tenant_id
    AND customer_id = p_customer_id
    AND status IN ('issued', 'refunded')
    AND created_at >= (pg_catalog.now() - interval '24 hours');

  SELECT COALESCE(pg_catalog.sum(amount_cents), 0)::bigint INTO v_rolling_pending
  FROM public.approval_requests
  WHERE tenant_id = p_tenant_id
    AND customer_id = p_customer_id
    AND action_type = 'create_invoice'
    AND status = 'pending'
    AND expires_at > pg_catalog.now()
    AND created_at >= (pg_catalog.now() - interval '24 hours');

  v_rolling_total := v_rolling_issued + v_rolling_pending;

  IF p_amount_cents <= 50000 AND (v_rolling_total + p_amount_cents::bigint) <= 50000 THEN
    INSERT INTO public.ops_invoices (
      tenant_id, customer_id, amount_cents, currency, description, status, idempotency_key, args_hash
    ) VALUES (
      p_tenant_id, p_customer_id, p_amount_cents, 'USD', v_safe_desc, 'issued', p_idempotency_key, p_args_hash
    )
    RETURNING id INTO v_new_id;

    INSERT INTO public.audit_entries (
      tenant_id, request_id, actor_id, command_id, event_id, tool_name,
      decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
    ) VALUES (
      p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', 'create_invoice',
      'ALLOW', 'RULE-02-ALLOW', p_policy_version, p_idempotency_key, p_args_hash, p_summary_redacted
    );

    RETURN pg_catalog.jsonb_build_object(
      'status', 'created',
      'decision', 'ALLOW',
      'http_status', 200,
      'invoice_id', v_new_id,
      'rolling_24h_cents', v_rolling_total + p_amount_cents::bigint
    );
  END IF;

  SELECT pg_catalog.count(*) INTO v_open_pending
  FROM public.approval_requests
  WHERE tenant_id = p_tenant_id
    AND status = 'pending'
    AND expires_at > pg_catalog.now();

  IF v_open_pending >= 25 THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'pending_queue_full',
      'http_status', 429,
      'message', 'Demo approval queue reached its 25 open pending limit.'
    );
  END IF;

  INSERT INTO public.approval_requests (
    tenant_id, action_type, target_table, customer_id, amount_cents,
    idempotency_key, args_hash, payload_redacted, payload_exec,
    rule_id, policy_version, requested_by, status
  ) VALUES (
    p_tenant_id, 'create_invoice', 'ops_invoices', p_customer_id, p_amount_cents,
    p_idempotency_key, p_args_hash, p_summary_redacted,
    pg_catalog.jsonb_build_object(
      'customer_id', p_customer_id,
      'amount_cents', p_amount_cents,
      'description', v_safe_desc,
      'idempotency_key', p_idempotency_key,
      'args_hash', p_args_hash
    ),
    CASE WHEN p_amount_cents > 50000 THEN 'RULE-02-SINGLE-CAP' ELSE 'RULE-02-ROLLING-CAP' END,
    p_policy_version, 'ACT-01', 'pending'
  )
  RETURNING id INTO v_new_id;

  INSERT INTO public.audit_entries (
    tenant_id, request_id, actor_id, command_id, event_id, tool_name,
    decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
  ) VALUES (
    p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', 'create_invoice',
    'REQUIRE_APPROVAL',
    CASE WHEN p_amount_cents > 50000 THEN 'RULE-02-SINGLE-CAP' ELSE 'RULE-02-ROLLING-CAP' END,
    p_policy_version, p_idempotency_key, p_args_hash, p_summary_redacted
  );

  RETURN pg_catalog.jsonb_build_object(
    'status', 'queued',
    'decision', 'REQUIRE_APPROVAL',
    'http_status', 202,
    'approval_request_id', v_new_id,
    'rolling_24h_cents', v_rolling_total
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.propose_invoice_atomic(text, uuid, integer, text, text, text, jsonb, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.propose_invoice_atomic(text, uuid, integer, text, text, text, jsonb, uuid, text) TO service_role;

-- 2. Atomic approval proposal RPC for refund_invoice, cancel_booking, and delete_customer.
--    Eliminates TOCTOU races, phantom audit rows, cross-table key collisions, and junk-UUID flooding.
CREATE OR REPLACE FUNCTION public.propose_approval_atomic(
  p_tenant_id text,
  p_action_type text,
  p_target_id uuid,
  p_idempotency_key text,
  p_args_hash text,
  p_payload_redacted jsonb,
  p_payload_exec jsonb,
  p_rule_id text,
  p_request_id uuid,
  p_policy_version text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_inv public.ops_invoices%ROWTYPE;
  v_existing_req public.approval_requests%ROWTYPE;
  v_target_table text;
  v_target_ok boolean := false;
  v_daily_writes bigint := 0;
  v_open_pending bigint := 0;
  v_new_id uuid;
BEGIN
  IF p_tenant_id <> 'demo-tenant' THEN
    RAISE EXCEPTION 'cross_tenant_denied' USING ERRCODE = '42501';
  END IF;
  IF p_args_hash IS NULL OR p_args_hash NOT LIKE 'v1:%' THEN
    RAISE EXCEPTION 'invalid_args_hash' USING ERRCODE = '22023';
  END IF;

  IF p_action_type = 'refund_invoice' THEN
    v_target_table := 'ops_invoices';
  ELSIF p_action_type = 'cancel_booking' THEN
    v_target_table := 'ops_bookings';
  ELSIF p_action_type = 'delete_customer' THEN
    v_target_table := 'ops_customers';
  ELSE
    RAISE EXCEPTION 'unsupported_action' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('idem:' || p_tenant_id || ':' || p_idempotency_key, 0)
  );

  -- Cross-table idempotency check against ops_invoices.
  SELECT * INTO v_existing_inv
  FROM public.ops_invoices
  WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    INSERT INTO public.audit_entries (
      tenant_id, request_id, actor_id, command_id, event_id, tool_name,
      decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
    ) VALUES (
      p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', p_action_type,
      'DENY', 'RULE-05-CONFLICT', p_policy_version, p_idempotency_key, p_args_hash, p_payload_redacted
    );
    RETURN pg_catalog.jsonb_build_object(
      'status', 'idempotency_conflict',
      'http_status', 409,
      'message', 'idempotency_key already used by another mutation'
    );
  END IF;

  SELECT * INTO v_existing_req
  FROM public.approval_requests
  WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing_req.args_hash <> p_args_hash THEN
      INSERT INTO public.audit_entries (
        tenant_id, request_id, actor_id, command_id, event_id, tool_name,
        decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
      ) VALUES (
        p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', p_action_type,
        'DENY', 'RULE-05-CONFLICT', p_policy_version, p_idempotency_key, p_args_hash, p_payload_redacted
      );
      RETURN pg_catalog.jsonb_build_object(
        'status', 'idempotency_conflict',
        'http_status', 409,
        'message', 'idempotency_key reused with different payload'
      );
    END IF;
    RETURN pg_catalog.jsonb_build_object(
      'status', 'replayed',
      'decision', 'REQUIRE_APPROVAL',
      'approval_status', CASE WHEN v_existing_req.status = 'pending' AND v_existing_req.expires_at <= pg_catalog.now() THEN 'expired' ELSE v_existing_req.status END,
      'http_status', 202,
      'approval_request_id', v_existing_req.id
    );
  END IF;

  -- Verify target existence and eligible state before queuing.
  IF p_action_type = 'refund_invoice' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.ops_invoices
      WHERE tenant_id = p_tenant_id AND id = p_target_id AND status = 'issued'
    ) INTO v_target_ok;
  ELSIF p_action_type = 'cancel_booking' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.ops_bookings
      WHERE tenant_id = p_tenant_id AND id = p_target_id AND status = 'confirmed'
    ) INTO v_target_ok;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.ops_customers
      WHERE tenant_id = p_tenant_id AND id = p_target_id AND status = 'active'
    ) INTO v_target_ok;
  END IF;

  IF NOT v_target_ok THEN
    INSERT INTO public.audit_entries (
      tenant_id, request_id, actor_id, command_id, event_id, tool_name,
      decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
    ) VALUES (
      p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', p_action_type,
      'DENY', 'RULE-02-TARGET', p_policy_version, p_idempotency_key, p_args_hash, p_payload_redacted
    );
    RETURN pg_catalog.jsonb_build_object(
      'status', 'target_unavailable',
      'http_status', 404,
      'message', 'Target record does not exist or is not eligible for this action'
    );
  END IF;

  -- Serialize tenant-wide demo caps (lock order: idem -> cap) after idempotency checks;
  -- return 429 with zero audit writes so spam cannot fill free-tier storage.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('cap:' || p_tenant_id, 0)
  );

  SELECT (
    (SELECT pg_catalog.count(*) FROM public.ops_invoices
     WHERE tenant_id = p_tenant_id AND created_at >= (pg_catalog.now() - interval '24 hours'))
    +
    (SELECT pg_catalog.count(*) FROM public.approval_requests
     WHERE tenant_id = p_tenant_id AND created_at >= (pg_catalog.now() - interval '24 hours'))
  ) INTO v_daily_writes;

  IF v_daily_writes >= 100 THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'daily_write_cap_reached',
      'http_status', 429,
      'message', 'Daily demo write limit (100) reached; try again later.'
    );
  END IF;

  SELECT pg_catalog.count(*) INTO v_open_pending
  FROM public.approval_requests
  WHERE tenant_id = p_tenant_id
    AND status = 'pending'
    AND expires_at > pg_catalog.now();

  IF v_open_pending >= 25 THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'pending_queue_full',
      'http_status', 429,
      'message', 'Demo approval queue reached its 25 open pending limit.'
    );
  END IF;

  INSERT INTO public.approval_requests (
    tenant_id, action_type, target_table, target_id,
    idempotency_key, args_hash, payload_redacted, payload_exec,
    rule_id, policy_version, requested_by, status
  ) VALUES (
    p_tenant_id, p_action_type, v_target_table, p_target_id,
    p_idempotency_key, p_args_hash, p_payload_redacted, p_payload_exec,
    p_rule_id, p_policy_version, 'ACT-01', 'pending'
  )
  RETURNING id INTO v_new_id;

  INSERT INTO public.audit_entries (
    tenant_id, request_id, actor_id, command_id, event_id, tool_name,
    decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
  ) VALUES (
    p_tenant_id, p_request_id, 'ACT-01', 'CMD-03', 'EVT-03', p_action_type,
    'REQUIRE_APPROVAL', p_rule_id, p_policy_version, p_idempotency_key, p_args_hash, p_payload_redacted
  );

  RETURN pg_catalog.jsonb_build_object(
    'status', 'queued',
    'decision', 'REQUIRE_APPROVAL',
    'http_status', 202,
    'approval_request_id', v_new_id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.propose_approval_atomic(text, text, uuid, text, text, jsonb, jsonb, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.propose_approval_atomic(text, text, uuid, text, text, jsonb, jsonb, text, uuid, text) TO service_role;
