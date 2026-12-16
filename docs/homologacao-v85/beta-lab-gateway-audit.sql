-- AUDIT COPY ONLY: do not run on production or add to automatic migrations.
-- Source: isolated test project bbhqzjghgcvxftfhdvdy.
create schema if not exists multiplica_beta85_lab;
revoke all on schema multiplica_beta85_lab from public,anon,authenticated;
grant usage on schema multiplica_beta85_lab to authenticated;
CREATE OR REPLACE FUNCTION multiplica_beta85_lab.mp85_lab_rpc(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_prefix text;
  v_actor text;
  v_dept text;
  v_pass text;
  v_login jsonb;
  v_token text;
  v_revision bigint;
  v_data jsonb;
  v_groups jsonb;
  v_action text := lower(coalesce(p_action,''));
begin
  if v_uid is null or not coalesce(multiplica_private.can_read_preview(),false) then
    raise exception using errcode='42501', message='BETA_ACCESS_DENIED';
  end if;
  if jsonb_typeof(coalesce(p_payload,'{}'::jsonb)) <> 'object' then
    raise exception using errcode='22023', message='BETA_INVALID_PAYLOAD';
  end if;
  v_prefix := 'beta85-lab-' || v_uid::text || '-';
  v_actor := v_prefix || 'actor';
  v_dept := 'Laboratório 8.5';
  if v_action = 'open' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_prefix)::bigint);
    -- These inserts may only create or update records belonging to the synthetic lab.
    if exists (
      select 1 from public.mp_entities e
      where e.entity_id like v_prefix || '%' and e.data->>'betaLabOwner' is distinct from v_uid::text
    ) then
      raise exception using errcode='42501',message='BETA_FIXTURE_COLLISION';
    end if;
    v_pass := gen_random_uuid()::text || gen_random_uuid()::text;
    insert into public.mp_entities(entity,entity_id,data)
      values
      ('people',v_actor,jsonb_build_object('id',v_actor,'name','Pastor de homologação','username',v_actor,'password','sha256$'||encode(extensions.digest('mp$2026$'||v_pass,'sha256'),'hex'),'passwordChanged',true,'role','Pastor','department',v_dept,'status','Ativo','startDate','2026-12-01','createdAt','2026-12-01','betaLabOwner',v_uid::text))
      on conflict(entity,entity_id) do update set
        data=public.mp_entities.data || jsonb_build_object('password',excluded.data->>'password','passwordChanged',true),
        version=public.mp_entities.version+1
      where public.mp_entities.data->>'betaLabOwner'=v_uid::text;
    insert into public.mp_entities(entity,entity_id,data) values
      ('departments',v_prefix||'dept',jsonb_build_object('id',v_prefix||'dept','name',v_dept,'description','Departamento fictício — sem dados da igreja','missionsEnabled',false,'betaLabOwner',v_uid::text)),
      ('people',v_prefix||'p1',jsonb_build_object('id',v_prefix||'p1','name','Pessoa fictícia A','role','Membro','department',v_dept,'status','Ativo','phone','','startDate','2026-12-01','createdAt','2026-12-01','betaLabOwner',v_uid::text)),
      ('people',v_prefix||'p2',jsonb_build_object('id',v_prefix||'p2','name','Pessoa fictícia B','role','Membro','department',v_dept,'status','Ativo','phone','','startDate','2026-12-01','createdAt','2026-12-02','betaLabOwner',v_uid::text)),
      ('attendances',v_prefix||'call',jsonb_build_object('id',v_prefix||'call','date','2026-12-13','type','Domingo','department',v_dept,'presentIds',jsonb_build_array(v_prefix||'p1'),'betaLabOwner',v_uid::text)),
      ('events',v_prefix||'event',jsonb_build_object('id',v_prefix||'event','title','Culto fictício de homologação','date','2026-12-20','department',v_dept,'createdBy',v_actor,'betaLabOwner',v_uid::text))
      on conflict(entity,entity_id) do nothing;
    v_login := public.mp_login(v_actor,v_pass);
    if not coalesce((v_login->>'ok')::boolean,false) or v_login->>'personId' <> v_actor then
      raise exception using errcode='42501',message='BETA_LEGACY_LOGIN_FAILED';
    end if;
    update public.mp_sessions set expires_at=least(expires_at,now()+interval '30 minutes')
      where token_hash=public.mp_hash_token(v_login->>'sessionToken') and person_id=v_actor;
    return v_login || jsonb_build_object('expiresAt',now()+interval '30 minutes','mode','synthetic-read-only');
  end if;
  v_token := coalesce(p_payload->>'p_session_token','');
  if length(v_token) <> 64 or not exists (
    select 1 from public.mp_sessions s
    where s.token_hash=public.mp_hash_token(v_token)
      and s.person_id=v_actor and s.role='Pastor' and s.expires_at>now()
  ) then
    raise exception using errcode='42501',message='BETA_SESSION_INVALID';
  end if;
  -- No call to any mutating business RPC in this gateway.
  if v_action = 'push' then
    raise exception using errcode='42501',message='BETA_LAB_READ_ONLY';
  elsif v_action = 'logout' then
    perform public.mp_logout(v_token);
    return jsonb_build_object('ok',true);
  elsif v_action = 'switch' then
    if nullif(trim(coalesce(p_payload->>'p_department','')),'') is not null
      and p_payload->>'p_department' <> v_dept then
      raise exception using errcode='42501',message='BETA_DEPARTMENT_FORBIDDEN';
    end if;
    return public.mp_switch_department(v_token,p_payload->>'p_department');
  elsif v_action not in ('snapshot','pull','activity') then
    raise exception using errcode='22023',message='BETA_UNKNOWN_ACTION';
  end if;
  -- Read only the synthetic namespace, not the copied church records or credentials.
  select coalesce(max(e.revision),0) into v_revision from public.mp_entities e
  where e.entity_id like v_prefix||'%' and e.data->>'betaLabOwner'=v_uid::text;
  if v_action='activity' then
    return jsonb_build_object('logs','[]'::jsonb,'activityLogs','[]'::jsonb,'total',0,'activity_log_count',0);
  end if;
  select coalesce(jsonb_object_agg(x.entity,x.items),'{}'::jsonb) into v_groups
  from (
    select e.entity,jsonb_agg(public.mp_safe_payload(e.entity,e.data-'betaLabOwner',e.version,e.deleted,e.updated_at,e.updated_by) order by e.revision,e.entity_id) items
    from public.mp_entities e
    where e.entity_id like v_prefix||'%' and e.data->>'betaLabOwner'=v_uid::text
      and (v_action='snapshot' or e.revision>greatest(coalesce((p_payload->>'p_since_revision')::bigint,0),0))
    group by e.entity
  ) x;
  if v_action='pull' then
    return jsonb_build_object('changes',v_groups,'server_revision',v_revision,'activity_log_count',0,'reset_required',false,'appVersion','v8.5.0');
  end if;
  v_data := jsonb_build_object('people','[]'::jsonb,'departments','[]'::jsonb,'attendances','[]'::jsonb,'goals','[]'::jsonb,'pastoralLogs','[]'::jsonb,'weeklyMissions','[]'::jsonb,'specialMissions','[]'::jsonb,'messageHistory','[]'::jsonb,'events','[]'::jsonb,'activityLogs','[]'::jsonb);
  return v_data || v_groups || jsonb_build_object('server_revision',v_revision,'activity_log_count',0,'appVersion','v8.5.0','dataGeneration','beta85-lab-bbhqzjghgcvxftfhdvdy','schemaVersion',11,'mode','synthetic-read-only');
end;
$function$
;
revoke all on function multiplica_beta85_lab.mp85_lab_rpc(text,jsonb) from public,anon,authenticated;
grant execute on function multiplica_beta85_lab.mp85_lab_rpc(text,jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.mp85_lab_rpc(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select multiplica_beta85_lab.mp85_lab_rpc(p_action,p_payload); $function$
;
revoke all on function public.mp85_lab_rpc(text,jsonb) from public,anon,authenticated;
grant execute on function public.mp85_lab_rpc(text,jsonb) to authenticated;
