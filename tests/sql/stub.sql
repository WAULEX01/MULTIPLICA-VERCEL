-- Ambiente descartável: imita só o que as migrações esperam do Supabase.
create role anon; create role authenticated;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
create publication supabase_realtime;
