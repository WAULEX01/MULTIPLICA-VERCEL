-- HOMOLOGACAO ONLY: project bbhqzjghgcvxftfhdvdy.
-- Create an additive INVOKER wrapper; never run against the official database.
-- No table DDL/DML, no changing existing functions, policies or permissions.
-- Run atomically with the deployment/migration transaction.
DO $guard$
BEGIN
  IF to_regprocedure('public.mp85_real_readonly()') IS NULL THEN
    RAISE EXCEPTION 'Expected isolated read RPC is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    WHERE p.oid = to_regprocedure('public.mp85_real_readonly()')
      AND p.provolatile = 's' AND NOT p.prosecdef
      AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
      AND has_function_privilege('authenticated',p.oid,'EXECUTE')
  ) THEN RAISE EXCEPTION 'Read RPC security prerequisites not met'; END IF;
END $guard$;

CREATE FUNCTION public.mp85_original_summary()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = ''
AS $summary$
DECLARE
  payload jsonb;
  section text;
  item_count integer;
  valid_count integer;
  unique_count integer;
  active_count bigint;
  calls_without_department bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='PREVIEW_ACCESS_DENIED';
  END IF;
  -- Existing RPC checks the preview allowlist for the authenticated caller.
  -- It is intentionally invoked as this same caller; no privileges are elevated.
  payload := public.mp85_real_readonly();
  IF payload->>'mode' IS DISTINCT FROM 'real-copy-read-only'
     OR payload->>'source' IS DISTINCT FROM 'homologacao'
     OR jsonb_typeof(payload->'revision') IS DISTINCT FROM 'number'
     OR NOT (payload ? 'asOf')
     OR jsonb_typeof(payload->'asOf') NOT IN ('string','null')
  THEN RAISE EXCEPTION 'INVALID_HOMOLOGATION_PROJECTION'; END IF;

  FOREACH section IN ARRAY ARRAY['people','departments','attendances','events'] LOOP
    IF jsonb_typeof(payload->section) IS DISTINCT FROM 'array'
    THEN RAISE EXCEPTION 'INVALID_HOMOLOGATION_PROJECTION'; END IF;
    item_count := jsonb_array_length(payload->section);
    SELECT count(*) FILTER (
      WHERE jsonb_typeof(elem)='object'
        AND jsonb_typeof(elem->'id')='string'
        AND btrim(elem->>'id')<>''
        AND elem->>'id' !~* '^(demo-|beta85-lab-)'
    ), count(DISTINCT elem->>'id')
      INTO valid_count, unique_count
    FROM jsonb_array_elements(payload->section) AS x(elem);
    IF item_count<>valid_count OR item_count<>unique_count
    THEN RAISE EXCEPTION 'INVALID_HOMOLOGATION_PROJECTION'; END IF;
  END LOOP;
  SELECT count(*) FILTER (WHERE elem->>'status'='Ativo') INTO active_count
    FROM jsonb_array_elements(payload->'people') AS x(elem);
  SELECT count(*) FILTER (WHERE coalesce(btrim(elem->>'department'),'')='')
    INTO calls_without_department FROM jsonb_array_elements(payload->'attendances') AS x(elem);

  -- No identifiers, names, phone numbers, individual attendance, or other rows
  -- are included in this returned value. Unknown nominal indicators remain null.
  RETURN jsonb_build_object(
    'mode','real-copy-summary-read-only','source','homologacao',
    'asOf',payload->'asOf','revision',payload->'revision',
    'records',jsonb_array_length(payload->'people'),'activeMembers',active_count,
    'departments',jsonb_array_length(payload->'departments'),
    'recordedCalls',jsonb_array_length(payload->'attendances'),
    'callsWithoutDepartment',calls_without_department,'events',jsonb_array_length(payload->'events'),
    'nominalAbsences',null,'pastoralRisk',null,'contacts',null
  );
END $summary$;

REVOKE ALL ON FUNCTION public.mp85_original_summary() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mp85_original_summary() TO authenticated;
