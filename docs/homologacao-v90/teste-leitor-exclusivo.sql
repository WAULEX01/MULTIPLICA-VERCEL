-- PROVA SOMENTE PARA O POSTGRES DESCARTAVEL DA CI.
-- Este arquivo nao e uma migracao. A guarda recusa qualquer banco com mp_entities.
\set ON_ERROR_STOP on
DO $guard$
BEGIN
 IF to_regclass('fixture.rows') IS NULL OR to_regclass('fixture.before_capture') IS NULL
    OR to_regprocedure('public.mp85_original_summary()') IS NULL
    OR to_regclass('public.mp_entities') IS NOT NULL
 THEN RAISE EXCEPTION 'FIXTURE_ONLY_NO_REAL_DATA'; END IF;
END $guard$;
BEGIN;
-- Emulacao da alegacao assinada da sessao, exclusivamente para fixtures.
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
$$;

CREATE TABLE fixture.mp90_source(
 entity text NOT NULL, entity_id text NOT NULL, data jsonb NOT NULL,
 revision bigint NOT NULL, deleted boolean NOT NULL, updated_at timestamptz NOT NULL,
 PRIMARY KEY(entity,entity_id)
);
INSERT INTO fixture.mp90_source VALUES
 ('people','p1','{"name":"Synthetic only","phone":"not returned","status":"Ativo"}',1,false,'2026-12-16 12:00:00Z'),
 ('people','p2','{"name":"Synthetic inactive","status":"Inativo"}',2,false,'2026-12-16 12:00:00Z'),
 ('departments','d1','{"name":"Synthetic department"}',3,false,'2026-12-16 12:01:00Z'),
 ('attendances','a1','{"department":null,"presentIds":["p1"]}',4,false,'2026-12-16 12:02:00Z'),
 ('attendances','a2','{"department":"Synthetic department","presentIds":[]}',5,false,'2026-12-16 12:03:00Z'),
 ('events','e1','{"title":"Synthetic event"}',6,false,'2026-12-16 12:04:00Z'),
 ('people','beta85-lab-fixture','{"status":"Ativo"}',99,false,'2026-12-16 14:00:00Z'),
 ('people','p3','{"status":"Ativo"}',100,true,'2026-12-16 14:00:00Z'),
 ('other','o1','{"name":"Never included"}',101,false,'2026-12-16 14:00:00Z');
CREATE TABLE fixture.mp90_before AS
 SELECT count(*) AS total,md5(string_agg(to_jsonb(s)::text,'|' ORDER BY entity,entity_id)) AS digest
 FROM fixture.mp90_source s;

-- Projecao separada: somente totais tipados e lista independente de leitores.
CREATE SCHEMA mp90_summary_private;
REVOKE ALL ON SCHEMA mp90_summary_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA mp90_summary_private TO authenticated;
CREATE TABLE mp90_summary_private.readers(
 user_id uuid PRIMARY KEY,
 enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE mp90_summary_private.snapshot(
 singleton boolean PRIMARY KEY CHECK(singleton),
 source_revision bigint NOT NULL CHECK(source_revision BETWEEN 0 AND 9007199254740991),
 as_of timestamptz,
 records bigint NOT NULL CHECK(records BETWEEN 0 AND 9007199254740991),
 active_members bigint NOT NULL CHECK(active_members BETWEEN 0 AND records),
 departments bigint NOT NULL CHECK(departments BETWEEN 0 AND 9007199254740991),
 recorded_calls bigint NOT NULL CHECK(recorded_calls BETWEEN 0 AND 9007199254740991),
 calls_without_department bigint NOT NULL CHECK(calls_without_department BETWEEN 0 AND recorded_calls),
 events bigint NOT NULL CHECK(events BETWEEN 0 AND 9007199254740991),
 CHECK(as_of IS NOT NULL OR (source_revision=0 AND records=0 AND departments=0 AND recorded_calls=0 AND events=0))
);
ALTER TABLE mp90_summary_private.readers ENABLE ROW LEVEL SECURITY;
ALTER TABLE mp90_summary_private.snapshot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mp90_summary_private.readers,mp90_summary_private.snapshot FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON mp90_summary_private.readers,mp90_summary_private.snapshot TO authenticated;
CREATE POLICY reader_self ON mp90_summary_private.readers FOR SELECT TO authenticated
 USING (enabled AND (SELECT auth.uid()) IS NOT NULL
  AND user_id=(SELECT auth.uid())
  AND (SELECT auth.jwt()->'is_anonymous')='false'::jsonb);
CREATE POLICY authorized_summary ON mp90_summary_private.snapshot FOR SELECT TO authenticated
 USING (EXISTS(SELECT 1 FROM mp90_summary_private.readers r WHERE r.enabled AND r.user_id=(SELECT auth.uid())));

-- Funcao em modo invoker: sem elevacao de privilegios e sem acesso a tabela nominal.
CREATE FUNCTION public.mp90_summary_readonly() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR (auth.jwt()->'is_anonymous') IS DISTINCT FROM 'false'::jsonb
    OR NOT EXISTS(SELECT 1 FROM mp90_summary_private.readers r WHERE r.enabled AND r.user_id=auth.uid())
 THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='SUMMARY_ACCESS_DENIED'; END IF;
 SELECT jsonb_build_object('mode','real-copy-summary-read-only','source','homologacao',
  'asOf',s.as_of,'revision',s.source_revision,'records',s.records,'activeMembers',s.active_members,
  'departments',s.departments,'recordedCalls',s.recorded_calls,'callsWithoutDepartment',s.calls_without_department,
  'events',s.events,'nominalAbsences',null,'pastoralRisk',null,'contacts',null) INTO result
 FROM mp90_summary_private.snapshot s WHERE s.singleton;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='55000', MESSAGE='SUMMARY_NOT_READY'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.mp90_summary_readonly() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mp90_summary_readonly() TO authenticated;

-- Validar acesso antes da atualizacao. Nao reutiliza o leitor nominal anterior (...016).
INSERT INTO mp90_summary_private.readers VALUES
 ('00000000-0000-4000-8000-000000000090',true),
 ('00000000-0000-4000-8000-000000000091',false);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000090',true);
SELECT set_config('request.jwt.claims','{"is_anonymous":false}',true);
DO $$ BEGIN
 BEGIN PERFORM public.mp90_summary_readonly(); RAISE EXCEPTION 'fabricated empty snapshot';
 EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
END $$;
RESET ROLE;

-- Atualizacao administrativa no fixture. Nao sera exposta como RPC na aplicacao.
-- A proposta futura deve ser adaptada e revisada antes de qualquer DDL na copia.
CREATE FUNCTION fixture.mp90_refresh() RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r record;
BEGIN
 WITH eligible AS (
  SELECT entity,entity_id,data,revision,updated_at FROM fixture.mp90_source
  WHERE NOT deleted AND entity_id NOT LIKE 'beta85-lab-%'
     AND entity IN ('people','departments','attendances','events')
 )
 SELECT coalesce(max(revision),0) AS source_revision,max(updated_at) AS as_of,
  count(*) FILTER(WHERE entity='people') AS records,
  count(*) FILTER(WHERE entity='people' AND data->>'status'='Ativo') AS active_members,
  count(*) FILTER(WHERE entity='departments') AS departments,
  count(*) FILTER(WHERE entity='attendances') AS recorded_calls,
  count(*) FILTER(WHERE entity='attendances' AND coalesce(btrim(data->>'department'),'')='') AS calls_without_department,
  count(*) FILTER(WHERE entity='events') AS events,
  count(*) FILTER(WHERE btrim(entity_id)='' OR entity_id ~* '^(demo-|beta85-lab-)') AS invalid_ids,
  count(*)-count(DISTINCT(entity,entity_id)) AS duplicate_ids INTO r FROM eligible;
 IF r.invalid_ids<>0 OR r.duplicate_ids<>0 THEN
  RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='INVALID_SOURCE_IDENTIFIERS';
 END IF;
 INSERT INTO mp90_summary_private.snapshot(singleton,source_revision,as_of,records,active_members,departments,recorded_calls,calls_without_department,events)
 VALUES(true,r.source_revision,r.as_of,r.records,r.active_members,r.departments,r.recorded_calls,r.calls_without_department,r.events)
 ON CONFLICT(singleton) DO UPDATE SET
  source_revision=excluded.source_revision,as_of=excluded.as_of,records=excluded.records,
  active_members=excluded.active_members,departments=excluded.departments,
  recorded_calls=excluded.recorded_calls,calls_without_department=excluded.calls_without_department,events=excluded.events;
END $$;
REVOKE ALL ON FUNCTION fixture.mp90_refresh() FROM PUBLIC,anon,authenticated,service_role;
SELECT fixture.mp90_refresh();
COMMIT;

-- O leitor exclusivo tem acesso apenas ao resumo e nunca ao RPC nominal anterior.
BEGIN READ ONLY;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000090',true);
SELECT set_config('request.jwt.claims','{"is_anonymous":false}',true);
DO $$
DECLARE actual jsonb;
BEGIN
 actual:=public.mp90_summary_readonly();
 IF actual IS DISTINCT FROM jsonb_build_object('mode','real-copy-summary-read-only','source','homologacao',
  'asOf','2026-12-16 12:04:00Z'::timestamptz,'revision',6,'records',2,'activeMembers',1,
  'departments',1,'recordedCalls',2,'callsWithoutDepartment',1,'events',1,
  'nominalAbsences',null,'pastoralRisk',null,'contacts',null)
 THEN RAISE EXCEPTION 'aggregate contract mismatch'; END IF;
 IF (SELECT count(*) FROM mp90_summary_private.readers)<>1 OR (SELECT count(*) FROM mp90_summary_private.snapshot)<>1
 THEN RAISE EXCEPTION 'RLS reader scope mismatch'; END IF;
 BEGIN PERFORM public.mp85_real_readonly(); RAISE EXCEPTION 'legacy nominal access granted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mp85_original_summary(); RAISE EXCEPTION 'legacy summary access granted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM fixture.mp90_refresh(); RAISE EXCEPTION 'admin refresh available'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
-- Todas as identidades nao autorizadas devem falhar, inclusive leitor legado.
DO $$
DECLARE id text;
BEGIN
 FOREACH id IN ARRAY ARRAY['','00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000099','00000000-0000-4000-8000-000000000016'] LOOP
  PERFORM set_config('request.jwt.claim.sub',id,true);
  IF (SELECT count(*) FROM mp90_summary_private.snapshot)<>0 THEN RAISE EXCEPTION 'RLS leaked summary'; END IF;
  BEGIN PERFORM public.mp90_summary_readonly(); RAISE EXCEPTION 'unauthorized identity granted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000090',true);
 FOREACH id IN ARRAY ARRAY['{}','{"is_anonymous":true}'] LOOP
  PERFORM set_config('request.jwt.claims',id,true);
  IF (SELECT count(*) FROM mp90_summary_private.snapshot)<>0 THEN RAISE EXCEPTION 'RLS accepted missing or anonymous claim'; END IF;
  BEGIN PERFORM public.mp90_summary_readonly(); RAISE EXCEPTION 'anonymous or missing claim granted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
END $$;
-- Confirmar que o leitor legado conserva exatamente seu acesso previo.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000016',true);
SELECT set_config('request.jwt.claims','{"is_anonymous":false}',true);
DO $$ BEGIN
 IF public.mp85_real_readonly()->>'mode' IS DISTINCT FROM 'real-copy-read-only' THEN RAISE EXCEPTION 'legacy contract changed'; END IF;
END $$;
ROLLBACK;

-- Escrita testada apenas no Postgres descartavel, em transacao revertida.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000090',true);
SELECT set_config('request.jwt.claims','{"is_anonymous":false}',true);
DO $$ BEGIN
 BEGIN UPDATE mp90_summary_private.snapshot SET records=0; RAISE EXCEPTION 'snapshot update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO mp90_summary_private.readers VALUES ('00000000-0000-4000-8000-000000000098',true); RAISE EXCEPTION 'self grant allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM mp90_summary_private.snapshot; RAISE EXCEPTION 'snapshot delete allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM data FROM fixture.mp90_source; RAISE EXCEPTION 'source read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
DO $$ BEGIN
 IF has_function_privilege('anon','public.mp90_summary_readonly()','EXECUTE')
 OR has_function_privilege('service_role','public.mp90_summary_readonly()','EXECUTE')
 OR has_table_privilege('anon','mp90_summary_private.snapshot','SELECT')
 OR has_table_privilege('service_role','mp90_summary_private.snapshot','SELECT')
 OR has_table_privilege('authenticated','mp90_summary_private.snapshot','INSERT,UPDATE,DELETE,TRUNCATE')
 OR has_table_privilege('authenticated','mp90_summary_private.readers','INSERT,UPDATE,DELETE,TRUNCATE')
 OR (SELECT prosecdef FROM pg_proc WHERE oid='public.mp90_summary_readonly()'::regprocedure)
 THEN RAISE EXCEPTION 'unexpected privilege'; END IF;
END $$;

-- Se houver identificador invalido, manter o ultimo resumo e nunca inferir zero.
BEGIN;
INSERT INTO fixture.mp90_source VALUES ('people','demo-invalid','{"status":"Ativo"}',8,false,'2026-12-16 12:05:00Z');
DO $$ BEGIN
 BEGIN PERFORM fixture.mp90_refresh(); RAISE EXCEPTION 'invalid identifiers accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 IF (SELECT records FROM mp90_summary_private.snapshot)<>2 OR (SELECT source_revision FROM mp90_summary_private.snapshot)<>6 THEN RAISE EXCEPTION 'snapshot replaced despite invalid input'; END IF;
END $$;
ROLLBACK;
DO $$ BEGIN
 IF (SELECT total FROM fixture.mp90_before)<>(SELECT count(*) FROM fixture.mp90_source)
 OR (SELECT digest FROM fixture.mp90_before) IS DISTINCT FROM
  (SELECT md5(string_agg(to_jsonb(s)::text,'|' ORDER BY entity,entity_id)) FROM fixture.mp90_source s)
 THEN RAISE EXCEPTION 'source fixture modified'; END IF;
END $$;
