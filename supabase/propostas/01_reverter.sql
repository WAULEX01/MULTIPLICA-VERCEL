-- Restaura a função exatamente como está em migrations/0001. Se a definição
-- exportada de produção for diferente, usar a exportada.
create or replace function public.mp_entity_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.revision := nextval('public.mp_revision_seq');
    if new.updated_at is null or new.updated_at = old.updated_at then
      new.updated_at := now();
    end if;
  elsif tg_op = 'INSERT' then
    if new.revision is null or new.revision <= 0 then
      new.revision := nextval('public.mp_revision_seq');
    end if;
    if new.updated_at is null then new.updated_at := now(); end if;
  end if;
  return new;
end;
$$;
