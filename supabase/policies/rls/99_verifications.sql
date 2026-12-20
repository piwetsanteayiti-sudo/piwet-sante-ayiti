-- =============================================================================
-- PIWÈT SANTE AYITI — Requêtes de vérification de la RLS
-- Usage : à exécuter après chaque migration (manuellement ou en CI).
--         Chaque requête doit renvoyer ZÉRO ligne.
-- Réf.  : threat-model.md M02 ; conception (tests de sécurité, T3 / I1)
-- =============================================================================

-- 1. Tables des schémas public et private sans RLS activée
select n.nspname as schema, c.relname as table_sans_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p')
  and n.nspname in ('public', 'private')
  and not c.relrowsecurity;

-- 2. Politiques d'écriture accordées à anon ou authenticated (interdites)
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where schemaname in ('public', 'private')
  and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
  and roles && array['anon', 'authenticated', 'public']::name[];

-- 3. Politiques sur les tables confidentielles (aucune n'est attendue)
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where tablename in ('contact_messages', 'newsletter_subscribers',
                    'admin_profiles', 'audit_logs', 'media_assets');

-- 4. Droits SQL résiduels d'anon / authenticated sur les tables confidentielles
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema in ('public', 'private')
  and table_name in ('contact_messages', 'newsletter_subscribers',
                     'admin_profiles', 'audit_logs', 'media_assets')
  and grantee in ('anon', 'authenticated');

-- 5. Droits de modification de service_role sur audit_logs (interdits)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_name = 'audit_logs'
  and grantee = 'service_role'
  and privilege_type in ('UPDATE', 'DELETE', 'TRUNCATE');

-- 6. Droits d'anon / authenticated sur le schéma private (aucun attendu)
select r.rolname, has_schema_privilege(r.rolname, 'private', 'USAGE') as usage
from pg_roles r
where r.rolname in ('anon', 'authenticated')
  and has_schema_privilege(r.rolname, 'private', 'USAGE');

-- 7. Politiques à toute la base (using true) hors paramètres publics
select schemaname, tablename, policyname
from pg_policies
where schemaname = 'public'
  and qual = 'true'
  and tablename <> 'site_settings';
