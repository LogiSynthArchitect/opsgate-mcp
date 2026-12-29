-- 5. Defense-in-depth read-time masking on v_public_audit_timeline so historical
--    (pre-0004) or future audit rows can never expose a raw operator auth UUID publicly.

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
  CASE
    WHEN summary_redacted ? 'operator_id'
      AND pg_catalog.jsonb_typeof(summary_redacted -> 'operator_id') = 'string'
      AND (summary_redacted ->> 'operator_id') NOT LIKE 'op:%'
    THEN pg_catalog.jsonb_set(
      summary_redacted,
      '{operator_id}',
      pg_catalog.to_jsonb(
        pg_catalog.concat('op:', pg_catalog.left(summary_redacted ->> 'operator_id', 8), '...')
      ),
      false
    )
    ELSE summary_redacted
  END AS summary_redacted,
  created_at
FROM public.audit_entries
WHERE tenant_id = 'demo-tenant'
ORDER BY created_at DESC;

REVOKE ALL ON public.v_public_audit_timeline FROM PUBLIC;
GRANT SELECT ON public.v_public_audit_timeline TO anon, authenticated;
