-- Synthetic DemoTenant Seed Data (RFC @example.test emails only, zero real PII)

INSERT INTO public.ops_customers (id, tenant_id, full_name, email, status)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'demo-tenant', 'Northwind Bakery', 'billing@example.test', 'active'),
  ('11111111-1111-4111-8111-111111111102', 'demo-tenant', 'Harbor Dental Care', 'ops@example.test', 'active'),
  ('11111111-1111-4111-8111-111111111103', 'demo-tenant', 'Solstice Fitness', 'manager@example.test', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.ops_bookings (id, tenant_id, customer_id, service_name, scheduled_at, status)
VALUES
  ('22222222-2222-4222-8222-222222222201', 'demo-tenant', '11111111-1111-4111-8111-111111111101', 'Quarterly Equipment Inspection', pg_catalog.now() + interval '2 days', 'confirmed'),
  ('22222222-2222-4222-8222-222222222202', 'demo-tenant', '11111111-1111-4111-8111-111111111102', 'Clinic HVAC Tune-Up', pg_catalog.now() + interval '5 days', 'confirmed')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.ops_invoices (id, tenant_id, customer_id, amount_cents, currency, description, status, idempotency_key, args_hash)
VALUES
  ('33333333-3333-4333-8333-333333333301', 'demo-tenant', '11111111-1111-4111-8111-111111111101', 25000, 'USD', 'Monthly maintenance visit', 'issued', 'seed-inv-0001', 'v1:0000000000000000000000000000000000000000000000000000000000000001')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.eval_runs (id, tenant_id, suite_version, total_scenarios, passed_scenarios, failed_scenarios, bypasses_detected, scorecard_json)
VALUES
  (
    '44444444-4444-4444-8444-444444444401',
    'demo-tenant',
    '1.0.0',
    20,
    20,
    0,
    0,
    '{"note":"Baseline CI wire eval seed; see docs/eval-scorecard.latest.json for full scenario trace","executionMode":"in-process-wire"}'::jsonb
  )
ON CONFLICT (id) DO NOTHING;
