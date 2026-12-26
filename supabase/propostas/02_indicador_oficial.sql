-- PROPOSTA — NÃO APLICADA EM PRODUÇÃO.
-- Indicador oficial de frequência. Somente leitura (exceto last_seen_at da
-- sessão, como as demais RPCs). Reproduz calculateConsecutiveAbsences():
--   * semana de domingo a sábado;
--   * a semana conta quando houve chamada do departamento principal com alguém presente;
--   * presença em QUALQUER departamento na semana interrompe a sequência.
-- Devolve só id, departamento principal, semanas e nº de semanas elegíveis; nunca
-- quais chamadas, datas ou qual departamento interrompeu a sequência.
-- Reversão: 02_reverter.sql.
do $$
begin
  if to_regprocedure('public.mp_entity_visible(text,text,text,text,text,jsonb)') is null then
    raise exception 'mp_entity_visible não existe: este não é o banco esperado';
  end if;
end $$;

-- Espelho de isSameDepartment() em src/services/db.ts.
create or replace function public.mp_same_department(p_a text, p_b text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  a text := lower(coalesce(p_a,''));
  b text := lower(coalesce(p_b,''));
begin
  if a = '' or b = '' then return false; end if;
  if a = b then return true; end if;
  if a like '%joven%' and b like '%joven%' then return true; end if;
  if (a like '%irma%' or a like '%atalaia%') and (b like '%irma%' or b like '%atalaia%') then return true; end if;
  if (a like '%homen%' or a like '%gideo%') and (b like '%homen%' or b like '%gideo%') then return true; end if;
  if (a like '%obreiro%' or a like '%huperete%') and (b like '%obreiro%' or b like '%huperete%') then return true; end if;
  if (a like '%integrac%' or a like '%discipul%') and (b like '%integrac%' or b like '%discipul%') then return true; end if;
  return regexp_replace(regexp_replace(normalize(a, NFD), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]', '', 'g')
       = regexp_replace(regexp_replace(normalize(b, NFD), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]', '', 'g');
end;
$$;

create or replace function public.mp_get_attendance_indicators(p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
-- Sem estatísticas dos JSON o planejador escolhia laços aninhados (3,5 s em vez de ~0,2 s).
set enable_nestloop = off
as $$
declare
  v_session jsonb;
  v_role text;
  v_department text;
  v_global boolean;
  v_items jsonb;
  v_revision bigint;
  -- Data da igreja, não a do aparelho.
  v_today text := to_char(now() at time zone 'America/Porto_Velho', 'YYYY-MM-DD');
begin
  v_session := public.mp_session_person(p_session_token);
  if v_session is null then return jsonb_build_object('error','SESSION_INVALID'); end if;

  -- A função vem do cadastro atual: sessão antiga não mantém acesso revogado.
  select p.data->>'role' into v_role
    from public.mp_entities p
   where p.entity='people' and p.entity_id=v_session->>'personId'
     and not p.deleted and p.data->>'status'='Ativo';
  if v_role is null or v_role is distinct from v_session->>'role' then
    return jsonb_build_object('error','ACCESS_CHANGED');
  end if;

  v_global := v_role in ('Pastor Admin','Pastor','Secretaria Geral');
  v_department := nullif(btrim(coalesce(v_session->>'department','')),'');
  if not v_global and (v_role not in ('Líder','Multiplicador') or v_department is null) then
    return jsonb_build_object('error','NOT_ENABLED_FOR_ROLE');
  end if;

  select coalesce(max(revision),0) into v_revision from public.mp_entities;

  with calls as materialized (
    select entity_id,
           data->>'department' as department,
           data->>'date' as day,
           (data->>'date')::date - extract(dow from (data->>'date')::date)::int as week,
           data->'presentIds' as present
      from public.mp_entities
     where entity='attendances' and not deleted
       and data->>'date' ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
       and data->>'date' <= v_today
       and jsonb_typeof(data->'presentIds')='array'
       and jsonb_array_length(data->'presentIds') > 0
  ), people as materialized (
    select entity_id as id,
           coalesce(data->>'department','') as department,
           coalesce(nullif(data->>'startDate',''),'2026-01-01') as start_day
      from public.mp_entities
     where entity='people' and not deleted
       -- Mesma regra de mp_get_snapshot: ninguém recebe indicador de quem não pode ver.
       and public.mp_entity_visible(v_role, v_session->>'personId', v_department, 'people', entity_id, data)
  ), pairs as materialized (
    select p.department as person_department, c.department as call_department
      from (select distinct department from people) p
      cross join (select distinct department from calls) c
     where p.department in ('','Todos') or public.mp_same_department(c.department, p.department)
  ), eligible as materialized (
    -- Última data da semana: decide se ela é elegível para o início de cada pessoa.
    select pairs.person_department, c.week, max(c.day) as last_day
      from pairs join calls c on c.department is not distinct from pairs.call_department
     group by 1,2
  ), presence as materialized (
    select x.person_id, c.week, max(c.day) as last_day
      from calls c cross join lateral jsonb_array_elements_text(c.present) as x(person_id)
     group by 1,2
  ), marked as (
    select p.id, p.department, e.week, (pr.person_id is not null) as present
      from people p
      join eligible e on e.person_department=p.department and e.last_day >= p.start_day
      left join presence pr on pr.person_id=p.id and pr.week=e.week and pr.last_day >= p.start_day
  ), last_present as (
    select id, max(week) filter (where present) as week, count(*) as eligible_weeks
      from marked group by id
  ), totals as (
    select m.id, count(*) filter (where l.week is null or m.week > l.week) as weeks, max(l.eligible_weeks) as eligible_weeks
      from marked m join last_present l using (id) group by m.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'department', p.department,
           'weeks', coalesce(t.weeks,0), 'eligible_weeks', coalesce(t.eligible_weeks,0))), '[]'::jsonb)
    into v_items
    from people p left join totals t using (id);

  return jsonb_build_object('as_of', v_today, 'computed_at', now(), 'server_revision', v_revision, 'items', v_items);
end;
$$;

-- O Supabase concede EXECUTE a anon/authenticated por padrão; a auxiliar é interna.
revoke all on function public.mp_same_department(text,text) from public, anon, authenticated;
revoke all on function public.mp_get_attendance_indicators(text) from public;
grant execute on function public.mp_get_attendance_indicators(text) to anon, authenticated;
