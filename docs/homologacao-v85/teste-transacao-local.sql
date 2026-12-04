\set ON_ERROR_STOP on
-- Executar após teste-rls-local.sql no mesmo banco descartável.
do $$
declare
 actor constant uuid='00000000-0000-0000-0000-000000000003';
 pastor constant uuid='00000000-0000-0000-0000-000000000001';
 c constant uuid='30000000-0000-0000-0000-000000000001';
 other_call constant uuid='30000000-0000-0000-0000-000000000002';
 a constant uuid='20000000-0000-0000-0000-000000000001';
 b constant uuid='20000000-0000-0000-0000-000000000002';
 other_person constant uuid='20000000-0000-0000-0000-000000000003';
 op1 constant uuid='50000000-0000-0000-0000-000000000001';
 op2 constant uuid='50000000-0000-0000-0000-000000000002';
 op3 constant uuid='50000000-0000-0000-0000-000000000003';
 empty constant uuid[]='{}';
 result jsonb;
begin
 if current_database()<>'mp85_local_lab' then raise exception 'Banco incorreto'; end if;
 result=mp85_lab.apply_presence_delta(actor,op1,c,1,array[a],empty);
 if result->>'status'<>'ack' or (result->>'version')::int<>2 then raise exception 'Primeiro ACK incorreto'; end if;
 result=mp85_lab.apply_presence_delta(actor,op1,c,1,array[a,a],empty);
 if result->>'replayed'<>'true' or (select version from mp85_lab.calls where id=c)<>2 then raise exception 'Reenvio duplicado'; end if;
 begin
  perform mp85_lab.apply_presence_delta(actor,op1,c,1,array[b],empty);
  raise exception 'ID reutilizado indevidamente';
 exception when invalid_parameter_value then null; end;
 result=mp85_lab.apply_presence_delta(pastor,op2,c,1,array[b],empty);
 if result->>'status'<>'ack' or (select count(*) from mp85_lab.presences where call_id=c)<>2 then raise exception 'União de deltas falhou'; end if;
 result=mp85_lab.apply_presence_delta(actor,op3,c,1,empty,array[a]);
 if result->>'status'<>'conflict' or (select count(*) from mp85_lab.presences where call_id=c)<>2 then raise exception 'Remoção obsoleta não bloqueada'; end if;
 if exists(select 1 from mp85_lab.operation_receipts where operation_id=op3) then raise exception 'Conflito recebeu ACK'; end if;
 begin
  perform mp85_lab.apply_presence_delta(actor,op3,other_call,1,array[other_person],empty);
  raise exception 'Acesso entre departamentos';
 exception when insufficient_privilege then null; end;
 begin
  perform mp85_lab.apply_presence_delta(actor,op3,c,3,array[other_person],empty);
  raise exception 'Presença cruzada';
 exception when insufficient_privilege then null; end;
 update mp85_lab.calls set deleted=true,version=version+1 where id=c;
 result=mp85_lab.apply_presence_delta(actor,op3,c,4,array[a],empty);
 if result->>'status'<>'conflict' or not (select deleted from mp85_lab.calls where id=c) then raise exception 'Registro excluído foi revivido'; end if;
 if (select count(*) from mp85_lab.operation_receipts)<>2 then raise exception 'Recibos indevidos'; end if;
end $$;
\echo 'Deltas, idempotência, conflitos e tombstones: aprovados'
