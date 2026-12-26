-- SOMENTE LEITURA. Conferida em 26/12/2026; repetir imediatamente antes de aplicar
-- e comparar com tests/sql/funcoes_producao.sql. O repositório não contém todas as
-- migrações de produção.
select p.proname as funcao, pg_get_function_identity_arguments(p.oid) as argumentos,
       p.prosecdef as security_definer, p.proacl as permissoes, pg_get_functiondef(p.oid) as definicao
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname like 'mp\_%' order by 1,2;
select tgname as gatilho, pg_get_triggerdef(oid) as definicao
  from pg_trigger where tgrelid='public.mp_entities'::regclass and not tgisinternal;
