-- PROPOSTA PARA REVISÃO. NÃO É MIGRAÇÃO AUTOMÁTICA.
-- Aplicar somente em um projeto Supabase novo e dedicado a dados sintéticos.
-- O operador deve confirmar o project_ref fora do SQL antes de qualquer execução.
-- Nenhuma tabela ou função do aplicativo oficial é alterada.
begin;
do $$
begin
  if current_setting('mp85.confirm_new_lab', true) is distinct from 'synthetic-only' then
    raise exception 'Homologação não autorizada. Revise o projeto de destino.';
  end if;
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
  ) then
    raise exception 'Projeto não está vazio. Não executar neste banco.';
  end if;
end
$$;
create schema mp85_lab;
revoke all on schema mp85_lab from public, anon, authenticated;
grant usage on schema mp85_lab to authenticated;

create table mp85_lab.departments (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(label) between 1 and 120),
  unique(label)
);
-- Provisionamento de papéis exclusivamente por administrador do servidor.
-- Não usar user_metadata ou papel fornecido pelo navegador.
create table mp85_lab.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('pastor','secretaria_geral','lider','secretario_departamental')),
  department_id uuid references mp85_lab.departments(id),
  active boolean not null default true,
  check ((role in ('pastor','secretaria_geral') and department_id is null)
      or (role in ('lider','secretario_departamental') and department_id is not null))
);
create table mp85_lab.people (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references mp85_lab.departments(id),
  label text not null check (label like 'FICTICIO %'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(department_id,id)
);
create table mp85_lab.calls (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references mp85_lab.departments(id),
  service_date date not null,
  service_type text not null check(service_type in ('Domingo','EBD','Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Manual')),
  version bigint not null default 1 check(version >= 1),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(department_id, service_date, service_type),
  unique(department_id,id)
);
create table mp85_lab.presences (
  department_id uuid not null,
  call_id uuid not null,
  person_id uuid not null,
  primary key (call_id,person_id),
  foreign key (department_id,call_id) references mp85_lab.calls(department_id,id),
  foreign key (department_id,person_id) references mp85_lab.people(department_id,id)
);
create table mp85_lab.responsibilities (
  department_id uuid not null,
  person_id uuid not null,
  slot text not null check(slot in ('lider_principal','secretario_1','secretario_2')),
  primary key(department_id,slot),
  unique(department_id,person_id),
  foreign key(department_id,person_id) references mp85_lab.people(department_id,id)
);
-- Recibos devem ser criados somente pelo futuro serviço transacional autorizado.
-- A chave de operação é idempotente por autor; não há payload pessoal no recibo.
create table mp85_lab.operation_receipts (
  actor_id uuid not null references mp85_lab.profiles(user_id),
  operation_id uuid not null,
  department_id uuid not null,
  call_id uuid not null,
  base_version bigint not null check(base_version>=0),
  resulting_version bigint not null check(resulting_version>=1),
  confirmed_at timestamptz not null default now(),
  primary key(actor_id,operation_id),
  foreign key(department_id,call_id) references mp85_lab.calls(department_id,id)
);
create table mp85_lab.device_diagnostics (
  actor_id uuid not null references mp85_lab.profiles(user_id),
  device_id uuid not null,
  reported_at timestamptz not null default now(),
  pending_count integer check(pending_count>=0),
  conflict_count integer check(conflict_count>=0),
  primary key(actor_id,device_id)
);
create index on mp85_lab.people(department_id);
create index on mp85_lab.calls(department_id,service_date);
create index on mp85_lab.presences(department_id);
create index on mp85_lab.operation_receipts(department_id);

alter table mp85_lab.departments enable row level security;
alter table mp85_lab.profiles enable row level security;
alter table mp85_lab.people enable row level security;
alter table mp85_lab.calls enable row level security;
alter table mp85_lab.presences enable row level security;
alter table mp85_lab.responsibilities enable row level security;
alter table mp85_lab.operation_receipts enable row level security;
alter table mp85_lab.device_diagnostics enable row level security;
revoke all on all tables in schema mp85_lab from public, anon, authenticated;
grant select on all tables in schema mp85_lab to authenticated;

create policy own_active_profile on mp85_lab.profiles for select to authenticated
  using (user_id=(select auth.uid()) and active);

-- A consulta a profiles está sujeita à própria RLS: apenas o perfil ativo
-- do solicitante é visível. Sem SECURITY DEFINER, sem recursão na política.
create policy dept_read on mp85_lab.departments for select to authenticated using (
 exists (select 1 from mp85_lab.profiles p where p.active and
 (p.role in ('pastor','secretaria_geral') or p.department_id=departments.id))
);
create policy people_read on mp85_lab.people for select to authenticated using (
 exists (select 1 from mp85_lab.profiles p where p.active and
 (p.role in ('pastor','secretaria_geral') or p.department_id=people.department_id))
);
create policy calls_read on mp85_lab.calls for select to authenticated using (
 exists (select 1 from mp85_lab.profiles p where p.active and
 (p.role in ('pastor','secretaria_geral') or p.department_id=calls.department_id))
);
create policy presence_read on mp85_lab.presences for select to authenticated using (
 exists (select 1 from mp85_lab.profiles p where p.active and
 (p.role in ('pastor','secretaria_geral') or p.department_id=presences.department_id))
);
create policy responsibilities_read on mp85_lab.responsibilities for select to authenticated using (
 exists (select 1 from mp85_lab.profiles p where p.active and
 (p.role in ('pastor','secretaria_geral') or p.department_id=responsibilities.department_id))
);
create policy receipt_read on mp85_lab.operation_receipts for select to authenticated using (
 exists (select 1 from mp85_lab.profiles p where p.active and
 (p.role='pastor' or p.user_id=operation_receipts.actor_id))
);
create policy diagnostics_pastor_only on mp85_lab.device_diagnostics for select to authenticated using (
 exists (select 1 from mp85_lab.profiles p where p.active and p.role='pastor')
);
-- Sem políticas ou grants de escrita para clientes. Sem publicação Realtime.
-- A exposição do schema na Data API depende de revisão posterior.
commit;
