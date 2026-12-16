#!/usr/bin/env bash
# Executa SOMENTE PostgreSQL descartável, sem portas publicadas e sem credenciais externas.
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo 'Node.js 22 local necessário.' >&2; exit 1; }
command -v docker >/dev/null || { echo 'Docker local necessário.' >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo 'Inicie o Docker local.' >&2; exit 1; }
name="mp85-local-test-$(date +%s)-$$"
container=""
cleanup(){ if [ -n "$container" ]; then docker rm -f "$container" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
container=$(docker run --rm -d --name "$name" --network none -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=mp85_local_lab postgres:17)
ready=0
for _ in $(seq 1 60); do
 if docker exec "$container" pg_isready -h /var/run/postgresql -U postgres -d mp85_local_lab >/dev/null 2>&1; then
  if docker exec "$container" psql -U postgres -d mp85_local_lab -Atqc 'select 1' >/dev/null 2>&1; then ready=1; break; fi
 fi
 sleep 1
done
[ "$ready" -eq 1 ] || { echo 'PostgreSQL local não iniciou.' >&2; exit 1; }
docker exec "$container" mkdir -p /tmp/mp85-tests
for f in schema-proposta.sql transacao-local.sql teste-rls-local.sql teste-transacao-local.sql; do
 docker cp "$f" "$container:/tmp/mp85-tests/$f"
done
sql(){ docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d mp85_local_lab "$@"; }
sql -f /tmp/mp85-tests/teste-rls-local.sql
sql -f /tmp/mp85-tests/teste-transacao-local.sql
# Concorrência real: dois processos PostgreSQL com a mesma versão base.
sql -c "insert into mp85_lab.people(id,department_id,label) values ('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000002','FICTICIO 4')"
sql -c "begin; select mp85_lab.apply_presence_delta('00000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000002',1,array['20000000-0000-0000-0000-000000000003']::uuid[],'{}'); select pg_sleep(1); commit;" &
a=$!
sql -c "begin; select mp85_lab.apply_presence_delta('00000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000005','30000000-0000-0000-0000-000000000002',1,array['20000000-0000-0000-0000-000000000004']::uuid[],'{}'); commit;" &
b=$!
wait "$a"
wait "$b"
sql <<'SQL'
do $$ begin
 if (select count(*) from mp85_lab.presences where call_id='30000000-0000-0000-0000-000000000002')<>2 then raise exception 'Concorrência: presença perdida'; end if;
 if (select version from mp85_lab.calls where id='30000000-0000-0000-0000-000000000002')<>3 then raise exception 'Concorrência: versão incorreta'; end if;
end $$;
SQL
MP85_FRESH_CONTAINER="$container" node --test teste-api-local.mjs teste-fila-local.mjs teste-recuperacao-local.mjs
echo 'OK: matriz RLS, transações, concorrência PostgreSQL e API HTTP local. Nenhum banco remoto foi usado.'
