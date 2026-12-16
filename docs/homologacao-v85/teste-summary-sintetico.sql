-- ONLY on disposable local test PostgreSQL. No actual data or live credentials.
\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
CREATE SCHEMA fixture;
CREATE TABLE fixture.rows(entity text, entity_id text, data jsonb);
INSERT INTO fixture.rows VALUES
 ('people','p1','{"id":"p1","name":"Synthetic Name","status":"Ativo"}'),
 ('people','p2','{"id":"p2","name":"Synthetic Inactive","status":"Inativo"}'),
 ('departments','d1','{"id":"d1","name":"Synthetic Department"}'),
 ('attendances','a1','{"id":"a1","department":null}'),
 ('attendances','a2','{"id":"a2","department":"Synthetic Department"}'),
 ('events','e1','{"id":"e1","title":"Synthetic Event"}');
CREATE FUNCTION fixture.protected_projection() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS DISTINCT FROM '00000000-0000-4000-8000-000000000016'::uuid THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='PREVIEW_ACCESS_DENIED';
 END IF;
 RETURN jsonb_build_object('mode','real-copy-read-only','source','homologacao','asOf','2026-12-16T13:00:00Z','revision',1)
  || (SELECT jsonb_object_agg(entity,items) FROM (SELECT entity,jsonb_agg(data) AS items FROM fixture.rows GROUP BY entity) as groups);
END $$;
GRANT USAGE ON SCHEMA fixture TO authenticated;
REVOKE ALL ON FUNCTION fixture.protected_projection() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fixture.protected_projection() TO authenticated;
CREATE FUNCTION public.mp85_real_readonly() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT fixture.protected_projection() $$;
REVOKE ALL ON FUNCTION public.mp85_real_readonly() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mp85_real_readonly() TO authenticated;

CREATE TABLE fixture.before_capture AS SELECT md5(string_agg(entity||':'||entity_id||':'||data::text,'|' ORDER BY entity,entity_id)) AS digest FROM fixture.rows;
