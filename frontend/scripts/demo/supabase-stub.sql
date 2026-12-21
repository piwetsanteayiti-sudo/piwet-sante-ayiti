-- Mode démo local (npm run dev:demo) : simulation minimale de
-- l'environnement Supabase, juste assez pour appliquer les migrations de
-- supabase/migrations/ dans PGlite (PostgreSQL en mémoire). Aucun secret,
-- aucune connexion à un projet Supabase.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
-- Supabase Storage (M3) : table des buckets seulement ; les fichiers ne sont
-- pas simulés.
create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
