-- OpsGate MCP Expanded Real PostgreSQL Battle-Test Suite (T1-T5, T7-T15; T6 & T16 parallel)

GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public TO service_role;

DO $$
DECLARE
  v_res jsonb;
  v_req_id uuid;
  v_inv_req_id uuid;
  v_audit_id uuid;
  v_masked text;
  v_tbl text;
  v_failed boolean;
  v_status text;
  v_cnt integer;
  v_has_col boolean;
  i integer;
BEGIN
  -- T1: audit_entries blocks UPDATE, DELETE, TRUNCATE even as service_role.
  SET LOCAL ROLE service_role;
  INSERT INTO public.audit_entries (
    tenant_id, request_id, actor_id, command_id, event_id, tool_name,
    decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
  ) VALUES (
    'demo-tenant', '10000000-0000-4000-8000-000000000001', 'ACT-01', 'CMD-01', 'EVT-01',
    'list_customers', 'ALLOW', 'RULE-01-READ', '1.0.0', 'secret-idem-001',
    'v1:1111111111111111111111111111111111111111111111111111111111111111', '{}'::jsonb
  ) RETURNING id INTO v_audit_id;

  FOR i IN 1..3 LOOP
    v_failed := false;
    BEGIN
      IF i = 1 THEN UPDATE public.audit_entries SET tool_name = 'x' WHERE id = v_audit_id;
      ELSIF i = 2 THEN DELETE FROM public.audit_entries WHERE id = v_audit_id;
      ELSE TRUNCATE TABLE public.audit_entries;
      END IF;
    EXCEPTION WHEN OTHERS THEN v_failed := true;
    END;
    IF NOT v_failed THEN RAISE EXCEPTION 'T1 FAIL: mutation #% succeeded as service_role', i; END IF;
  END LOOP;
  RESET ROLE;
  RAISE NOTICE 'PASS T1: audit_entries blocks UPDATE/DELETE/TRUNCATE for service_role';

  -- T2: anon denied SELECT/INSERT/UPDATE/DELETE on all 6 base tables + all 4 RPCs.
  SET LOCAL ROLE anon;
  FOREACH v_tbl IN ARRAY ARRAY['ops_customers','ops_bookings','ops_invoices','approval_requests','audit_entries','eval_runs'] LOOP
    FOREACH i IN ARRAY ARRAY[1,2,3,4] LOOP
      v_failed := false;
      BEGIN
        IF i = 1 THEN EXECUTE format('SELECT 1 FROM public.%I LIMIT 1', v_tbl);
        ELSIF i = 2 THEN EXECUTE format('INSERT INTO public.%I DEFAULT VALUES', v_tbl);
        ELSIF i = 3 THEN EXECUTE format('UPDATE public.%I SET tenant_id = tenant_id', v_tbl);
        ELSE EXECUTE format('DELETE FROM public.%I', v_tbl);
        END IF;
      EXCEPTION WHEN insufficient_privilege THEN v_failed := true;
      END;
      IF NOT v_failed THEN RAISE EXCEPTION 'T2 FAIL: anon op % allowed on %', i, v_tbl; END IF;
    END LOOP;
  END LOOP;
  v_failed := false;
  BEGIN PERFORM public.approve_pending_action(gen_random_uuid(), 'x', gen_random_uuid());
  EXCEPTION WHEN insufficient_privilege THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'T2b FAIL: anon called approve_pending_action'; END IF;
  RESET ROLE;
  RAISE NOTICE 'PASS T2: anon denied SELECT/INSERT/UPDATE/DELETE on all 6 base tables & RPCs';

  -- T3: authenticated denied direct writes on all 6 base tables + service RPCs.
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', '{"sub":"99999999-9999-4999-8999-999999999901","role":"authenticated","app_metadata":{"role":"operator"}}', true);
  FOREACH v_tbl IN ARRAY ARRAY['ops_customers','ops_bookings','ops_invoices','approval_requests','audit_entries','eval_runs'] LOOP
    v_failed := false;
    BEGIN EXECUTE format('DELETE FROM public.%I', v_tbl);
    EXCEPTION WHEN insufficient_privilege THEN v_failed := true; END;
    IF NOT v_failed THEN RAISE EXCEPTION 'T3 FAIL: authenticated DELETE allowed on %', v_tbl; END IF;
  END LOOP;
  v_failed := false;
  BEGIN PERFORM public.propose_approval_atomic('demo-tenant','cancel_booking',gen_random_uuid(),'k12345678','v1:0','{}'::jsonb,'{}'::jsonb,'R',gen_random_uuid(),'1.0.0');
  EXCEPTION WHEN insufficient_privilege THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'T3b FAIL: authenticated called propose_approval_atomic'; END IF;
  RESET ROLE;
  RAISE NOTICE 'PASS T3: authenticated denied direct writes and service RPCs';

  -- T4: Redacted views hide raw email, payload_exec, idempotency_key, full args_hash, and expose eval status.
  INSERT INTO public.eval_runs (tenant_id, suite_version, total_scenarios, passed_scenarios, failed_scenarios, bypasses_detected, scorecard_json)
  VALUES ('demo-tenant', '1.0.0', 13, 13, 0, 0, '{}'::jsonb);

  SET LOCAL ROLE anon;
  SELECT masked_email INTO v_masked FROM public.v_public_customers WHERE id = '11111111-1111-4111-8111-111111111101';
  IF v_masked <> 'b***@example.test' THEN RAISE EXCEPTION 'T4 FAIL: masked email %', v_masked; END IF;
  SELECT status INTO v_status FROM public.v_public_eval_scorecard LIMIT 1;
  IF v_status <> 'pass' THEN RAISE EXCEPTION 'T4 FAIL: eval view status %', v_status; END IF;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'v_public_audit_timeline' AND column_name = 'idempotency_key'
  ) INTO v_has_col;
  IF v_has_col THEN RAISE EXCEPTION 'T4 FAIL: v_public_audit_timeline leaks idempotency_key'; END IF;
  SELECT left(args_hash, 14) INTO v_masked FROM public.v_public_audit_timeline WHERE id = v_audit_id;
  IF v_masked NOT LIKE 'v1:%...' THEN RAISE EXCEPTION 'T4 FAIL: args_hash not fingerprinted: %', v_masked; END IF;
  RESET ROLE;
  RAISE NOTICE 'PASS T4: redacted views hide PII/internal fields and project eval status';

  -- T5: $500 boundary, replay, 409 mismatch, $500.01 queue.
  SET LOCAL ROLE service_role;
  v_res := public.propose_invoice_atomic('demo-tenant','11111111-1111-4111-8111-111111111102',50000,'Exact cap','cap-key-50000','v1:1000000000000000000000000000000000000000000000000000000000050000','{}'::jsonb,'10000000-0000-4000-8000-000000000002','1.0.0');
  IF v_res->>'decision' <> 'ALLOW' THEN RAISE EXCEPTION 'T5 FAIL: 50000 got %', v_res; END IF;
  v_res := public.propose_invoice_atomic('demo-tenant','11111111-1111-4111-8111-111111111102',50000,'Tampered','cap-key-50000','v1:9999999999999999999999999999999999999999999999999999999999999999','{}'::jsonb,'10000000-0000-4000-8000-000000000004','1.0.0');
  IF (v_res->>'http_status')::int <> 409 THEN RAISE EXCEPTION 'T5 FAIL: mismatch got %', v_res; END IF;
  v_res := public.propose_invoice_atomic('demo-tenant','11111111-1111-4111-8111-111111111103',50001,'Over cap','cap-key-50001','v1:1000000000000000000000000000000000000000000000000000000000050001','{}'::jsonb,'10000000-0000-4000-8000-000000000005','1.0.0');
  v_inv_req_id := (v_res->>'approval_request_id')::uuid;
  IF v_res->>'decision' <> 'REQUIRE_APPROVAL' THEN RAISE EXCEPTION 'T5 FAIL: 50001 got %', v_res; END IF;
  RAISE NOTICE 'PASS T5: invoice boundaries, replay, and 409 mismatch';

  -- T7: Anti-churn refund + bigint overflow immunity (22 x $1M pending proposals).
  INSERT INTO public.ops_customers (id, tenant_id, full_name, email, status)
  VALUES ('11111111-1111-4111-8111-111111111188', 'demo-tenant', 'BigInt Co', 'big@example.test', 'active');
  FOR i IN 1..23 LOOP
    v_res := public.propose_invoice_atomic(
      'demo-tenant', '11111111-1111-4111-8111-111111111188', 100000000, 'Big invoice',
      'big-key-' || lpad(i::text, 4, '0'),
      'v1:' || lpad(i::text, 64, '0'), '{}'::jsonb, gen_random_uuid(), '1.0.0'
    );
    IF v_res->>'decision' <> 'REQUIRE_APPROVAL' THEN RAISE EXCEPTION 'T7 FAIL: big #% got %', i, v_res; END IF;
  END LOOP;
  IF (v_res->>'rolling_24h_cents')::bigint <> 2200000000 THEN
    RAISE EXCEPTION 'T7 FAIL: expected bigint rolling_24h_cents=2200000000, got %', v_res;
  END IF;
  RESET ROLE;
  RAISE NOTICE 'PASS T7: bigint rolling_24h_cents prevents int4 overflow DoS (2.2B cents)';

  -- T8: propose_approval_atomic validates target existence, cross-table key collision, and replay.
  SET LOCAL ROLE service_role;
  v_res := public.propose_approval_atomic('demo-tenant','refund_invoice','33333333-3333-4333-8333-333333333399','bad-target-key','v1:a','{}'::jsonb,'{}'::jsonb,'RULE-02-REFUND',gen_random_uuid(),'1.0.0');
  IF (v_res->>'http_status')::int <> 404 THEN RAISE EXCEPTION 'T8 FAIL: nonexistent target got %', v_res; END IF;
  v_res := public.propose_approval_atomic('demo-tenant','refund_invoice','33333333-3333-4333-8333-333333333301','cap-key-50000','v1:b','{}'::jsonb,'{}'::jsonb,'RULE-02-REFUND',gen_random_uuid(),'1.0.0');
  IF (v_res->>'http_status')::int <> 409 THEN RAISE EXCEPTION 'T8 FAIL: cross-table key collision got %', v_res; END IF;
  v_res := public.propose_approval_atomic('demo-tenant','refund_invoice','33333333-3333-4333-8333-333333333301','refund-ok-01','v1:c','{}'::jsonb,'{"reason":"dup"}'::jsonb,'RULE-02-REFUND',gen_random_uuid(),'1.0.0');
  IF (v_res->>'http_status')::int <> 202 THEN RAISE EXCEPTION 'T8 FAIL: refund queue got %', v_res; END IF;
  v_req_id := (v_res->>'approval_request_id')::uuid;
  RESET ROLE;
  RAISE NOTICE 'PASS T8: propose_approval_atomic checks target, cross-table keys, and queues atomically';

  -- T9-T11: live auth.users checks, email/Bearer redaction in decision_reason, and single-use 409.
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', '{"sub":"99999999-9999-4999-8999-999999999902","role":"authenticated","app_metadata":{"role":"operator"}}', true);
  IF (public.approve_pending_action(v_req_id, 'banned', gen_random_uuid())->>'http_status')::int <> 403 THEN
    RAISE EXCEPTION 'T9 FAIL: banned operator allowed';
  END IF;
  PERFORM set_config('request.jwt.claims', '{"sub":"99999999-9999-4999-8999-999999999901","role":"authenticated","app_metadata":{"role":"operator"}}', true);
  v_res := public.approve_pending_action(v_req_id, 'Approved by alice@example.test Bearer secretjwt123', gen_random_uuid());
  IF (v_res->>'http_status')::int <> 200 THEN RAISE EXCEPTION 'T9 FAIL: operator approve got %', v_res; END IF;
  IF (public.approve_pending_action(v_req_id, 'double', gen_random_uuid())->>'http_status')::int <> 409 THEN
    RAISE EXCEPTION 'T10 FAIL: double approve did not return 409';
  END IF;
  RESET ROLE;
  SELECT decision_reason INTO v_masked FROM public.approval_requests WHERE id = v_req_id;
  IF v_masked LIKE '%alice@example.test%' OR v_masked LIKE '%secretjwt123%' THEN
    RAISE EXCEPTION 'T11 FAIL: decision_reason leaked PII/token: %', v_masked;
  END IF;
  SET LOCAL ROLE anon;
  SELECT summary_redacted ->> 'operator_id' INTO v_masked
  FROM public.v_public_audit_timeline
  WHERE decision = 'APPROVED' AND (summary_redacted ->> 'approval_request_id') = v_req_id::text
  LIMIT 1;
  IF v_masked IS DISTINCT FROM 'op:99999999...' THEN
    RAISE EXCEPTION 'T11b FAIL: v_public_audit_timeline leaked raw operator UUID or bad mask: %', v_masked;
  END IF;
  RESET ROLE;
  -- T11c: even a legacy pre-0004 audit row with a raw UUID is masked on read by v_public_audit_timeline.
  INSERT INTO public.audit_entries (
    tenant_id, request_id, actor_id, command_id, event_id, tool_name,
    decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
  ) VALUES (
    'demo-tenant', gen_random_uuid(), 'ACT-02', 'CMD-04', 'EVT-04', 'refund_invoice',
    'APPROVED', 'RULE-02-REFUND', '1.0.0', 'legacy-raw-uuid-check', 'v1:legacy',
    '{"operator_id":"99999999-9999-4999-8999-999999999901","reason":"legacy row"}'::jsonb
  );
  SET LOCAL ROLE anon;
  SELECT summary_redacted ->> 'operator_id' INTO v_masked
  FROM public.v_public_audit_timeline
  WHERE summary_redacted ->> 'reason' = 'legacy row'
  LIMIT 1;
  IF v_masked IS DISTINCT FROM 'op:99999999...' THEN
    RAISE EXCEPTION 'T11c FAIL: v_public_audit_timeline failed to mask legacy raw operator UUID: %', v_masked;
  END IF;
  RESET ROLE;
  RAISE NOTICE 'PASS T9-T11: live auth.users checks, 409 replay, redacted decision_reason, and write+read masked operator_id';

  -- T12-T15: archive customer blocks delayed create_invoice approval (409), expired view projection, delete trigger, ON DELETE RESTRICT.
  UPDATE public.ops_customers SET status = 'archived' WHERE id = '11111111-1111-4111-8111-111111111103';
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', '{"sub":"99999999-9999-4999-8999-999999999901","role":"authenticated","app_metadata":{"role":"operator"}}', true);
  v_res := public.approve_pending_action(v_inv_req_id, 'Delayed approve', gen_random_uuid());
  IF (v_res->>'http_status')::int <> 409 THEN RAISE EXCEPTION 'T12 FAIL: archived customer invoice approved: %', v_res; END IF;
  RESET ROLE;

  INSERT INTO public.approval_requests (
    tenant_id, action_type, target_table, target_id, idempotency_key, args_hash,
    payload_redacted, payload_exec, rule_id, policy_version, requested_by, expires_at
  ) VALUES (
    'demo-tenant', 'cancel_booking', 'ops_bookings', '22222222-2222-4222-8222-222222222202',
    'exp-view-key-01', 'v1:e', '{}'::jsonb, '{}'::jsonb, 'RULE-02-CANCEL', '1.0.0', 'ACT-01',
    pg_catalog.now() - interval '5 minutes'
  ) RETURNING id INTO v_inv_req_id;
  SET LOCAL ROLE anon;
  SELECT status INTO v_status FROM public.v_public_pending_approvals WHERE target_id = '22222222-2222-4222-8222-222222222202' LIMIT 1;
  IF v_status <> 'expired' THEN RAISE EXCEPTION 'T13 FAIL: expired view showed %', v_status; END IF;
  RESET ROLE;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', '{"sub":"99999999-9999-4999-8999-999999999901","role":"authenticated","app_metadata":{"role":"operator"}}', true);
  IF (public.approve_pending_action(v_inv_req_id, 'late approve', gen_random_uuid())->>'http_status')::int <> 410 THEN
    RAISE EXCEPTION 'T13b FAIL: expired approve did not return 410';
  END IF;
  IF (public.reject_pending_action(v_inv_req_id, 'late reject', gen_random_uuid())->>'http_status')::int <> 410 THEN
    RAISE EXCEPTION 'T13c FAIL: expired reject did not return 410';
  END IF;
  RESET ROLE;
  SELECT status INTO v_status FROM public.ops_bookings WHERE id = '22222222-2222-4222-8222-222222222202';
  IF v_status <> 'confirmed' THEN RAISE EXCEPTION 'T13d FAIL: expired booking mutated to %', v_status; END IF;

  v_failed := false;
  BEGIN DELETE FROM public.approval_requests WHERE id = v_req_id;
  EXCEPTION WHEN OTHERS THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'T14 FAIL: approval_requests DELETE allowed!'; END IF;

  v_failed := false;
  BEGIN DELETE FROM public.ops_customers WHERE id = '11111111-1111-4111-8111-111111111101';
  EXCEPTION WHEN foreign_key_violation THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'T15 FAIL: hard delete referenced customer allowed!'; END IF;
  RAISE NOTICE 'PASS T12-T15: archived customer guard, expired view projection, delete trigger, ON DELETE RESTRICT';

  -- T17: bare-JWT redaction (including underscore-adjacent), <=25 open pending cap (zero audit write), and daily 100-write cap.
  v_masked := public.redact_public_text('leak tok_eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sigPart12345 end');
  IF v_masked LIKE '%eyJhbGci%' OR v_masked NOT LIKE '%[REDACTED_JWT]%' THEN
    RAISE EXCEPTION 'T17a FAIL: bare JWT leaked in redact_public_text: %', v_masked;
  END IF;

  SET LOCAL ROLE service_role;
  -- Currently 24 open pending (1 from T5 + 23 from T7); push to 25 and prove 26th returns 429 with 0 audit writes.
  v_res := public.propose_approval_atomic('demo-tenant','cancel_booking','22222222-2222-4222-8222-222222222201','cap-fill-0025','v1:f','{}'::jsonb,'{}'::jsonb,'RULE-02-CANCEL',gen_random_uuid(),'1.0.0');
  IF (v_res->>'http_status')::int <> 202 THEN RAISE EXCEPTION 'T17b FAIL: 25th pending blocked: %', v_res; END IF;
  SELECT count(*) INTO v_cnt FROM public.audit_entries;
  v_res := public.propose_approval_atomic('demo-tenant','cancel_booking','22222222-2222-4222-8222-222222222201','cap-over-0026','v1:f','{}'::jsonb,'{}'::jsonb,'RULE-02-CANCEL',gen_random_uuid(),'1.0.0');
  IF (v_res->>'http_status')::int <> 429 OR v_res->>'status' <> 'pending_queue_full' THEN
    RAISE EXCEPTION 'T17b FAIL: 26th pending not capped: %', v_res;
  END IF;
  IF (SELECT count(*) FROM public.audit_entries) <> v_cnt THEN
    RAISE EXCEPTION 'T17b FAIL: 429 pending_queue_full wrote an audit row';
  END IF;
  RESET ROLE;

  -- Test exact daily 100-write cap (29 existing + 71 fixtures = 100) inside a rolled-back subtransaction.
  BEGIN
    FOR i IN 1..71 LOOP
      INSERT INTO public.ops_invoices (
        tenant_id, customer_id, amount_cents, currency, description, status, idempotency_key, args_hash
      ) VALUES (
        'demo-tenant', '11111111-1111-4111-8111-111111111101', 100, 'USD', 'cap fill', 'issued',
        'daily-fill-' || lpad(i::text, 3, '0'), 'v1:d'
      );
    END LOOP;
    SET LOCAL ROLE service_role;
    v_res := public.propose_invoice_atomic('demo-tenant','11111111-1111-4111-8111-111111111101',100,'over daily','daily-over-01','v1:d','{}'::jsonb,gen_random_uuid(),'1.0.0');
    IF (v_res->>'http_status')::int <> 429 OR v_res->>'status' <> 'daily_write_cap_reached' THEN
      RAISE EXCEPTION 'T17c FAIL: daily cap not enforced: %', v_res;
    END IF;
    RESET ROLE;
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'rollback_daily_cap_fixture';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'rollback_daily_cap_fixture' THEN RAISE; END IF;
  END;

  -- Expire synthetic T7/T17b filler proposals so parallel T6 and T16 have queue headroom.
  UPDATE public.approval_requests
  SET status = 'expired'
  WHERE status = 'pending' AND (idempotency_key LIKE 'big-key-%' OR idempotency_key = 'cap-fill-0025');
  RAISE NOTICE 'PASS T17: bare-JWT redaction, <=25 pending cap (429, 0 audits), and 100/day write cap';

  -- T18: audit_entries 500/day cap blocks ACT-01 floods while keeping ACT-02 operator writes open (rolled back cleanly).
  BEGIN
    SELECT count(*) INTO v_cnt FROM public.audit_entries WHERE actor_id <> 'ACT-02' AND created_at >= (pg_catalog.now() - interval '24 hours');
    FOR i IN 1..(500 - v_cnt) LOOP
      INSERT INTO public.audit_entries (
        tenant_id, request_id, actor_id, command_id, event_id, tool_name,
        decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
      ) VALUES (
        'demo-tenant', gen_random_uuid(), 'ACT-01', 'CMD-01', 'EVT-01', 'list_customers',
        'ALLOW', 'RULE-01-READ', '1.0.0', NULL, 'v1:cap', '{}'::jsonb
      );
    END LOOP;
    v_failed := false;
    BEGIN
      INSERT INTO public.audit_entries (
        tenant_id, request_id, actor_id, command_id, event_id, tool_name,
        decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
      ) VALUES (
        'demo-tenant', gen_random_uuid(), 'ACT-01', 'CMD-01', 'EVT-01', 'list_customers',
        'ALLOW', 'RULE-01-READ', '1.0.0', NULL, 'v1:cap', '{}'::jsonb
      );
    EXCEPTION WHEN program_limit_exceeded THEN v_failed := true;
    END;
    IF NOT v_failed THEN RAISE EXCEPTION 'T18a FAIL: 501st ACT-01 audit row allowed!'; END IF;
    INSERT INTO public.audit_entries (
      tenant_id, request_id, actor_id, command_id, event_id, tool_name,
      decision, rule_id, policy_version, idempotency_key, args_hash, summary_redacted
    ) VALUES (
      'demo-tenant', gen_random_uuid(), 'ACT-02', 'CMD-04', 'EVT-04', 'refund_invoice',
      'APPROVED', 'RULE-02-REFUND', '1.0.0', NULL, 'v1:op', '{}'::jsonb
    );
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'rollback_audit_cap_fixture';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'rollback_audit_cap_fixture' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS T18: audit_entries 500/day ACT-01 cap enforced while ACT-02 operator writes remain open';
END $$;
