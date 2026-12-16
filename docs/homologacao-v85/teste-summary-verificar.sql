\set ON_ERROR_STOP on
DO $$
BEGIN
 IF has_function_privilege('anon','public.mp85_original_summary()','EXECUTE') OR has_function_privilege('service_role','public.mp85_original_summary()','EXECUTE')
 THEN RAISE EXCEPTION 'unexpected function access'; END IF;
 IF has_table_privilege('authenticated','fixture.rows','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'unexpected table access'; END IF;
 IF (SELECT prosecdef FROM pg_proc WHERE oid='public.mp85_original_summary()'::regprocedure) THEN RAISE EXCEPTION 'unexpected definer'; END IF;
END $$;
BEGIN READ ONLY;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000099',true);
DO $$ BEGIN
 BEGIN PERFORM public.mp85_original_summary(); RAISE EXCEPTION 'unlisted identity granted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','',true);
DO $$ BEGIN
 BEGIN PERFORM public.mp85_original_summary(); RAISE EXCEPTION 'no identity granted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000016',true);
DO $$
DECLARE summary jsonb;
BEGIN
 summary:=public.mp85_original_summary();
 IF summary IS DISTINCT FROM '{"mode":"real-copy-summary-read-only","source":"homologacao","asOf":"2026-12-16T13:00:00Z","revision":1,"records":2,"activeMembers":1,"departments":1,"recordedCalls":2,"callsWithoutDepartment":1,"events":1,"nominalAbsences":null,"pastoralRisk":null,"contacts":null}'::jsonb
 THEN RAISE EXCEPTION 'incorrect aggregate-only summary'; END IF;
END $$;
ROLLBACK;
-- Assert source records remain unchanged, including synthetic data and identifiers.
DO $$ BEGIN
 IF (SELECT count(*) FROM fixture.rows)<>6 OR (SELECT digest FROM fixture.before_capture) IS DISTINCT FROM (SELECT md5(string_agg(entity||':'||entity_id||':'||data::text,'|' ORDER BY entity,entity_id)) FROM fixture.rows) THEN RAISE EXCEPTION 'fixture changed'; END IF;
END $$;
