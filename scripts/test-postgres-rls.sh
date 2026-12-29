#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER_NAME="opsgate-pg-battle-$$"
PORT="${OPSGATE_PG_PORT:-55432}"
DB_PASS="opsgate_local_test_pw"
DB_URL="postgresql://postgres:${DB_PASS}@127.0.0.1:${PORT}/postgres"
OUT1="$(mktemp)"
OUT2="$(mktemp)"
OUT3="$(mktemp)"
OUT4="$(mktemp)"

cleanup() {
  rm -f "${OUT1}" "${OUT2}" "${OUT3}" "${OUT4}"
  docker rm -f "${CONTAINER_NAME}" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[PG-BATTLE] Starting ephemeral postgres:16-alpine on port ${PORT}..."
docker run -d --rm \
  --name "${CONTAINER_NAME}" \
  -e "POSTGRES_PASSWORD=${DB_PASS}" \
  -e "POSTGRES_DB=postgres" \
  -p "127.0.0.1:${PORT}:5432" \
  postgres:16-alpine >/dev/null

for i in $(seq 1 30); do
  if psql "${DB_URL}" -v ON_ERROR_STOP=1 -c "SELECT 1;" >/dev/null 2>&1; then
    break
  fi
  if [ "${i}" -eq 30 ]; then
    echo "[PG-BATTLE] FAIL: Postgres did not become ready in time" >&2
    exit 1
  fi
  sleep 0.5
done

echo "[PG-BATTLE] Bootstrapping Supabase-compatible roles and auth shim..."
psql "${DB_URL}" -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY,
  deleted_at timestamptz,
  banned_until timestamptz,
  raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(auth.jwt() ->> 'sub', '')::uuid;
$$;

GRANT EXECUTE ON FUNCTION auth.jwt() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

INSERT INTO auth.users (id, deleted_at, banned_until, raw_app_meta_data) VALUES
  ('99999999-9999-4999-8999-999999999901', NULL, NULL, '{"role":"operator"}'::jsonb),
  ('99999999-9999-4999-8999-999999999902', NULL, now() + interval '1 day', '{"role":"operator"}'::jsonb),
  ('99999999-9999-4999-8999-999999999903', NULL, NULL, '{"role":"viewer"}'::jsonb),
  ('99999999-9999-4999-8999-999999999904', now(), NULL, '{"role":"operator"}'::jsonb)
ON CONFLICT (id) DO NOTHING;
SQL

echo "[PG-BATTLE] Applying all SQL migrations and seed.sql..."
for mig in "${ROOT_DIR}"/supabase/migrations/*.sql; do
  psql "${DB_URL}" -v ON_ERROR_STOP=1 -f "${mig}" >/dev/null
done
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f "${ROOT_DIR}/supabase/seed.sql" >/dev/null

echo "[PG-BATTLE] Running SQL/RLS/trigger/RPC/view/cap assertions (T1-T5, T7-T15, T17-T18)..."
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f "${ROOT_DIR}/supabase/tests/rls_and_concurrency.sql"

echo "[PG-BATTLE] Running T6 parallel TOCTOU test (2 x \$300 distinct keys)..."
psql "${DB_URL}" -v ON_ERROR_STOP=1 -c "
  INSERT INTO public.ops_customers (id, tenant_id, full_name, email, status)
  VALUES ('11111111-1111-4111-8111-111111111199', 'demo-tenant', 'Race Test Co', 'race@example.test', 'active')
  ON CONFLICT (id) DO NOTHING;
" >/dev/null

psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "
  SET ROLE service_role;
  SELECT public.propose_invoice_atomic('demo-tenant','11111111-1111-4111-8111-111111111199',30000,'A','race-inv-key-aaaa','v1:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','{\"amount_cents\":30000}'::jsonb,'aaaaaaaa-0000-4000-8000-000000000001','1.0.0')::text;
" >"${OUT1}" &
PID1=$!
psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "
  SET ROLE service_role;
  SELECT public.propose_invoice_atomic('demo-tenant','11111111-1111-4111-8111-111111111199',30000,'B','race-inv-key-bbbb','v1:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','{\"amount_cents\":30000}'::jsonb,'aaaaaaaa-0000-4000-8000-000000000002','1.0.0')::text;
" >"${OUT2}" &
PID2=$!
wait "${PID1}" "${PID2}"

INV_COUNT="$(psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM public.ops_invoices WHERE customer_id = '11111111-1111-4111-8111-111111111199';")"
REQ_COUNT="$(psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM public.approval_requests WHERE customer_id = '11111111-1111-4111-8111-111111111199';")"
if [ "${INV_COUNT}" != "1" ] || [ "${REQ_COUNT}" != "1" ]; then
  echo "[PG-BATTLE] FAIL T6: invoices=${INV_COUNT}, approvals=${REQ_COUNT}" >&2
  exit 1
fi
echo "[PG-BATTLE] PASS T6: distinct-key \$300 race serialized (invoices=1, approvals=1)"

echo "[PG-BATTLE] Running T16 parallel same-idempotency_key race on propose_approval_atomic..."
psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "
  SET ROLE service_role;
  SELECT public.propose_approval_atomic('demo-tenant','cancel_booking','22222222-2222-4222-8222-222222222201','race-same-key-01','v1:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc','{\"reason\":\"r\"}'::jsonb,'{\"reason\":\"r\"}'::jsonb,'RULE-02-CANCEL','bbbbbbbb-0000-4000-8000-000000000001','1.0.0')::text;
" >"${OUT3}" &
PID3=$!
psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "
  SET ROLE service_role;
  SELECT public.propose_approval_atomic('demo-tenant','cancel_booking','22222222-2222-4222-8222-222222222201','race-same-key-01','v1:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc','{\"reason\":\"r\"}'::jsonb,'{\"reason\":\"r\"}'::jsonb,'RULE-02-CANCEL','bbbbbbbb-0000-4000-8000-000000000002','1.0.0')::text;
" >"${OUT4}" &
PID4=$!
wait "${PID3}" "${PID4}"

SAME_REQ="$(psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM public.approval_requests WHERE idempotency_key = 'race-same-key-01';")"
SAME_AUD="$(psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM public.audit_entries WHERE idempotency_key = 'race-same-key-01';")"
if [ "${SAME_REQ}" != "1" ] || [ "${SAME_AUD}" != "1" ]; then
  echo "[PG-BATTLE] FAIL T16: requests=${SAME_REQ}, audits=${SAME_AUD}" >&2
  exit 1
fi
echo "[PG-BATTLE] PASS T16: same-key propose_approval_atomic race serialized (requests=1, audits=1)"
echo "[PG-BATTLE] ALL 18/18 POSTGRES BATTLE TESTS PASSED"
