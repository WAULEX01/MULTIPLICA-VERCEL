-- PROPOSTA — NÃO APLICADA EM PRODUÇÃO.
-- Conferido em 26/12/2026: a função de produção é equivalente à do repositório.
--
-- Problema: a revisão era reservada antes de a transação confirmar. Com dois
-- envios simultâneos, a revisão 11 podia ficar visível antes da 10. Quem
-- consultasse nesse intervalo guardava o cursor 11 e nunca receberia a 10.
--
-- Solução: um único escritor por vez entre "reservar revisão" e "confirmar".
-- mp_realtime_signal (linha única) já serializava o final da escrita; aqui a
-- fila começa antes de reservar o número. Reversão: 01_reverter.sql.
create or replace function public.mp_entity_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('mp_entities_revision'));
  -- Inclusive no INSERT: o valor default já foi reservado antes da trava.
  new.revision := nextval('public.mp_revision_seq');
  if tg_op = 'UPDATE' then
    if new.updated_at is null or new.updated_at = old.updated_at then
      new.updated_at := now();
    end if;
  elsif new.updated_at is null then
    new.updated_at := now();
  end if;
  return new;
end;
$$;
