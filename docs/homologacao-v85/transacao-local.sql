-- Rascunho executável SOMENTE no laboratório local descartável.
-- Não expor como RPC. O futuro servidor deve obter p_actor da sessão verificada,
-- nunca aceitar um identificador de autor enviado pelo cliente.
begin;
do $$
begin
 if current_database() <> 'mp85_local_lab' or current_setting('mp85.confirm_new_lab',true) is distinct from 'synthetic-only' then
  raise exception 'Destino não é o laboratório local autorizado';
 end if;
end $$;
alter table mp85_lab.operation_receipts add column request_fingerprint text not null check (length(request_fingerprint)=64);
create function mp85_lab.apply_presence_delta(
 p_actor uuid,p_operation uuid,p_call uuid,p_base bigint,p_add uuid[],p_remove uuid[]
) returns jsonb language plpgsql security invoker set search_path = pg_catalog,mp85_lab as $$
declare
 actor mp85_lab.profiles%rowtype;
 call_row mp85_lab.calls%rowtype;
 receipt mp85_lab.operation_receipts%rowtype;
 adds uuid[]; removes uuid[]; fingerprint text;
 next_version bigint;
begin
 if p_actor is null or p_operation is null or p_call is null or p_base is null or p_base<0
    or p_add is null or p_remove is null
    or cardinality(p_add)+cardinality(p_remove)>1200
    or array_position(p_add,null) is not null or array_position(p_remove,null) is not null then
  raise exception 'Operação inválida' using errcode='22023';
 end if;
 select coalesce(array_agg(distinct x order by x),'{}'::uuid[]) into adds from unnest(p_add) x;
 select coalesce(array_agg(distinct x order by x),'{}'::uuid[]) into removes from unnest(p_remove) x;
 if adds && removes then raise exception 'Inclusão e remoção simultâneas' using errcode='22023'; end if;
 select * into actor from mp85_lab.profiles where user_id=p_actor and active for share;
 if not found then raise exception 'Acesso negado' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text||':'||p_operation::text,0));
 select * into call_row from mp85_lab.calls where id=p_call for update;
 if not found or (actor.role not in ('pastor','secretaria_geral') and actor.department_id is distinct from call_row.department_id) then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 fingerprint=encode(sha256(convert_to(jsonb_build_array(p_call,p_base,adds,removes)::text,'UTF8')),'hex');
 select * into receipt from mp85_lab.operation_receipts where actor_id=p_actor and operation_id=p_operation;
 if found then
  if receipt.request_fingerprint<>fingerprint then raise exception 'ID reutilizado com conteúdo diferente' using errcode='22023'; end if;
  return jsonb_build_object('status','ack','version',receipt.resulting_version,'replayed',true);
 end if;
 if call_row.deleted or p_base>call_row.version or (cardinality(removes)>0 and p_base<>call_row.version) then
  return jsonb_build_object('status','conflict','version',call_row.version);
 end if;
 if exists(select 1 from unnest(adds||removes) x where not exists(
  select 1 from mp85_lab.people p where p.id=x and p.department_id=call_row.department_id
    and (p.active or x=any(removes))
 )) then raise exception 'Pessoa não autorizada no departamento' using errcode='42501'; end if;
 delete from mp85_lab.presences where call_id=p_call and person_id=any(removes);
 insert into mp85_lab.presences(department_id,call_id,person_id)
 select call_row.department_id,p_call,x from unnest(adds) x on conflict do nothing;
 update mp85_lab.calls set version=version+1,updated_at=now() where id=p_call returning version into next_version;
 insert into mp85_lab.operation_receipts(actor_id,operation_id,department_id,call_id,base_version,resulting_version,request_fingerprint)
 values(p_actor,p_operation,call_row.department_id,p_call,p_base,next_version,fingerprint);
 return jsonb_build_object('status','ack','version',next_version,'replayed',false);
end $$;
revoke all on function mp85_lab.apply_presence_delta(uuid,uuid,uuid,bigint,uuid[],uuid[]) from public,anon,authenticated;
-- Nenhuma permissão de execução concedida a clientes. Somente operador local.
commit;
