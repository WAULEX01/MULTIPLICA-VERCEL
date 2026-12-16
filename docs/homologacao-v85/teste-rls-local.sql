-- Banco PostgreSQL descartável. Emula apenas o contexto auth.uid() para testar RLS.
-- Não é um servidor Supabase Auth nem deve ser aplicado ao projeto oficial.
\set ON_ERROR_STOP on
do $$ begin
 if current_database()<>'mp85_local_lab' then raise exception 'Banco local incorreto'; end if;
end $$;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
set mp85.confirm_new_lab='synthetic-only';
\ir schema-proposta.sql
\ir transacao-local.sql

insert into auth.users select ('00000000-0000-0000-0000-00000000000'||i)::uuid from generate_series(1,6) i;
insert into mp85_lab.departments(id,label) values
 ('10000000-0000-0000-0000-000000000001','FICTICIO A'),
 ('10000000-0000-0000-0000-000000000002','FICTICIO B');
insert into mp85_lab.profiles(user_id,role,department_id,active) values
 ('00000000-0000-0000-0000-000000000001','pastor',null,true),
 ('00000000-0000-0000-0000-000000000002','secretaria_geral',null,true),
 ('00000000-0000-0000-0000-000000000003','lider','10000000-0000-0000-0000-000000000001',true),
 ('00000000-0000-0000-0000-000000000004','secretario_departamental','10000000-0000-0000-0000-000000000002',true),
 ('00000000-0000-0000-0000-000000000005','lider','10000000-0000-0000-0000-000000000001',false);
insert into mp85_lab.people(id,department_id,label) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','FICTICIO 1'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','FICTICIO 2'),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002','FICTICIO 3');
insert into mp85_lab.calls(id,department_id,service_date,service_type) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','2026-11-29','Domingo'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','2026-11-29','Domingo');
insert into mp85_lab.device_diagnostics(actor_id,device_id,pending_count,conflict_count)
 values('00000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000001',2,0);

set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$ begin
 if (select count(*) from mp85_lab.people)<>3 or (select count(*) from mp85_lab.device_diagnostics)<>1 then raise exception 'Pastor: leitura incorreta'; end if;
 if has_function_privilege(current_user,'mp85_lab.apply_presence_delta(uuid,uuid,uuid,bigint,uuid[],uuid[])','EXECUTE') then raise exception 'RPC exposta'; end if;
 if has_table_privilege(current_user,'mp85_lab.people','UPDATE') or has_table_privilege(current_user,'mp85_lab.calls','INSERT') then raise exception 'Gravação direta permitida'; end if;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$ begin
 if (select count(*) from mp85_lab.people)<>3 or (select count(*) from mp85_lab.device_diagnostics)<>0 then raise exception 'Secretaria geral: escopo incorreto'; end if;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
do $$ begin
 if (select count(*) from mp85_lab.people)<>2 or (select count(*) from mp85_lab.calls)<>1 or (select count(*) from mp85_lab.device_diagnostics)<>0 then raise exception 'Líder: escopo incorreto'; end if;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000004';
do $$ begin
 if (select count(*) from mp85_lab.people)<>1 or exists(select 1 from mp85_lab.people where label='FICTICIO 1') then raise exception 'Secretário departamental: escopo incorreto'; end if;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000005';
do $$ begin
 if exists(select 1 from mp85_lab.people) then raise exception 'Inativo obteve acesso'; end if;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000006';
do $$ begin
 if exists(select 1 from mp85_lab.people) then raise exception 'Sem perfil obteve acesso'; end if;
end $$;
reset role;
do $$ begin
 if has_schema_privilege('anon','mp85_lab','USAGE') then raise exception 'Anônimo obteve acesso'; end if;
end $$;
\echo 'RLS: matriz local aprovada'
