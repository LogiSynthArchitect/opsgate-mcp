-- 4. Mask operator auth UUID in public audit_entries.summary_redacted while preserving
--    full decided_by UUID internally on approval_requests (omitted by v_public_pending_approvals).

CREATE OR REPLACE FUNCTION public.approve_pending_action(
  p_request_id uuid,
  p_decision_reason text,
  p_trace_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_is_operator boolean := false;
  v_req public.approval_requests%ROWTYPE;
  v_rows integer := 0;
  v_customer_active boolean := false;
  v_safe_reason text;
  v_masked_operator text;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 'unauthorized', 'http_status', 401);
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = v_uid
      AND deleted_at IS NULL
      AND (banned_until IS NULL OR banned_until < pg_catalog.now())
      AND (raw_app_meta_data ->> 'role') = 'operator'
  ) INTO v_is_operator;

  IF NOT v_is_operator THEN
    RETURN pg_catalog.jsonb_build_object('status', 'forbidden', 'http_status', 403);
  END IF;

  SELECT * INTO v_req
  FROM public.approval_requests
  WHERE id = p_request_id AND tenant_id = 'demo-tenant'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status', 'not_found', 'http_status', 404);
  END IF;
  IF v_req.status <> 'pending' THEN
    RETURN pg_catalog.jsonb_build_object('status', 'already_resolved', 'http_status', 409);
  END IF;
  IF v_req.expires_at <= pg_catalog.now() THEN
    RETURN pg_catalog.jsonb_build_object('status', 'expired', 'http_status', 410);
  END IF;

  v_safe_reason := NULLIF(pg_catalog.btrim(public.redact_public_text(p_decision_reason)), '');
  v_masked_operator := pg_catalog.concat('op:', pg_catalog.left(v_uid::text, 8), '...');

  IF v_req.action_type = 'create_invoice' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.ops_customers
      WHERE id = (v_req.payload_exec ->> 'customer_id')::uuid
        AND tenant_id = v_req.tenant_id
        AND status = 'active'
    ) INTO v_customer_active;
    IF NOT v_customer_active THEN
      RETURN pg_catalog.jsonb_build_object('status', 'stale_target', 'http_status', 409);
    END IF;
    INSERT INTO public.ops_invoices (
      tenant_id, customer_id, amount_cents, currency, description, status, idempotency_key, args_hash
    ) VALUES (
      v_req.tenant_id,
      (v_req.payload_exec ->> 'customer_id')::uuid,
      (v_req.payload_exec ->> 'amount_cents')::integer,
      'USD',
      public.redact_public_text(v_req.payload_exec ->> 'description'),
      'issued',
      v_req.idempotency_key,
      v_req.args_hash
    );
  ELSIF v_req.action_type = 'refund_invoice' THEN
    UPDATE public.ops_invoices
    SET status = 'refunded'
    WHERE id = v_req.target_id AND tenant_id = v_req.tenant_id AND status = 'issued';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN pg_catalog.jsonb_build_object('status', 'stale_target', 'http_status', 409);
    END IF;
  ELSIF v_req.action_type = 'cancel_booking' THEN
    UPDATE public.ops_bookings
    SET status = 'cancelled'
    WHERE id = v_req.target_id AND tenant_id = v_req.tenant_id AND status = 'confirmed';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN pg_catalog.jsonb_build_object('status', 'stale_target', 'http_status', 409);
    END IF;
  ELSIF v_req.action_type = 'delete_customer' THEN
    UPDATE public.ops_customers
    SET status = 'archived'
    WHERE id = v_req.target_id AND tenant_id = v_req.tenant_id AND status = 'active';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN pg_catalog.jsonb_build_object('status', 'stale_target', 'http_status', 409);
    END IF;
  ELSE
    RETURN pg_catalog.jsonb_build_object('status', 'unsupported_action', 'http_status', 400);
  END IF;

  UPDATE public.approval_requests
  SET status = 'approved',
      decided_by = v_uid,
      decided_at = pg_catalog.now(),
      decision_reason = v_safe_reason
  WHERE id = v_req.id AND status = 'pending';

  INSERT INTO public.audit_entries (
    tenant_id, request_id, actor_id, command_id, event_id, tool_name,
    decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
  ) VALUES (
    v_req.tenant_id, p_trace_id, 'ACT-02', 'CMD-04', 'EVT-04', v_req.action_type,
    'APPROVED', v_req.rule_id, v_req.policy_version, v_req.idempotency_key, v_req.args_hash,
    pg_catalog.jsonb_build_object(
      'approval_request_id', v_req.id,
      'operator_id', v_masked_operator,
      'reason', v_safe_reason
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'status', 'approved',
    'http_status', 200,
    'approval_request_id', v_req.id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.approve_pending_action(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_pending_action(uuid, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_pending_action(
  p_request_id uuid,
  p_decision_reason text,
  p_trace_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_is_operator boolean := false;
  v_req public.approval_requests%ROWTYPE;
  v_reason text;
  v_masked_operator text;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 'unauthorized', 'http_status', 401);
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = v_uid
      AND deleted_at IS NULL
      AND (banned_until IS NULL OR banned_until < pg_catalog.now())
      AND (raw_app_meta_data ->> 'role') = 'operator'
  ) INTO v_is_operator;

  IF NOT v_is_operator THEN
    RETURN pg_catalog.jsonb_build_object('status', 'forbidden', 'http_status', 403);
  END IF;

  v_reason := pg_catalog.btrim(public.redact_public_text(p_decision_reason));
  IF v_reason = '' THEN
    RETURN pg_catalog.jsonb_build_object('status', 'reason_required', 'http_status', 422);
  END IF;

  SELECT * INTO v_req
  FROM public.approval_requests
  WHERE id = p_request_id AND tenant_id = 'demo-tenant'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status', 'not_found', 'http_status', 404);
  END IF;
  IF v_req.status <> 'pending' THEN
    RETURN pg_catalog.jsonb_build_object('status', 'already_resolved', 'http_status', 409);
  END IF;
  IF v_req.expires_at <= pg_catalog.now() THEN
    RETURN pg_catalog.jsonb_build_object('status', 'expired', 'http_status', 410);
  END IF;

  v_masked_operator := pg_catalog.concat('op:', pg_catalog.left(v_uid::text, 8), '...');

  UPDATE public.approval_requests
  SET status = 'rejected',
      decided_by = v_uid,
      decided_at = pg_catalog.now(),
      decision_reason = v_reason
  WHERE id = v_req.id AND status = 'pending';

  INSERT INTO public.audit_entries (
    tenant_id, request_id, actor_id, command_id, event_id, tool_name,
    decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
  ) VALUES (
    v_req.tenant_id, p_trace_id, 'ACT-02', 'CMD-05', 'EVT-05', v_req.action_type,
    'REJECTED', v_req.rule_id, v_req.policy_version, v_req.idempotency_key, v_req.args_hash,
    pg_catalog.jsonb_build_object(
      'approval_request_id', v_req.id,
      'operator_id', v_masked_operator,
      'reason', v_reason
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'status', 'rejected',
    'http_status', 200,
    'approval_request_id', v_req.id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reject_pending_action(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_pending_action(uuid, text, uuid) TO authenticated;
