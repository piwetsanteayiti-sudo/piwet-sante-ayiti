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
                    'admin_profiles', 'audit_logs', 'media_assets',
                    'mfa_recovery_codes');

-- 4. Droits SQL résiduels d'anon / authenticated sur les tables confidentielles
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema in ('public', 'private')
  and table_name in ('contact_messages', 'newsletter_subscribers',
                     'admin_profiles', 'audit_logs', 'media_assets',
                     'mfa_recovery_codes')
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

-- 8. PDF présents dans public-publications sans publication publiée associée
--    (M15 : un fichier non publié ne doit jamais rester public)
select m.id, m.path
from public.media_assets m
where m.bucket = 'public-publications'
  and not exists (select 1 from public.publications p
                  where p.pdf_id = m.id and p.status = 'published');

-- 9. Fonctions du schéma public exécutables par anon ou authenticated
--    (les fonctions du catalogue sont réservées à l'API, service_role)
select p.proname, r.rolname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) r
where n.nspname = 'public'
  and has_function_privilege(r.rolname, p.oid, 'EXECUTE');

-- 10. Fonctions du schéma private exécutables par anon ou authenticated
--     (purge des messages, garde-fous : réservées à l'API, service_role)
select p.proname, r.rolname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) r
where n.nspname = 'private'
  and has_function_privilege(r.rolname, p.oid, 'EXECUTE');

-- 11. Colonnes de contact_messages évoquant des données de santé (§ 17.4, M22)
select column_name
from information_schema.columns
where table_schema = 'private'
  and table_name = 'contact_messages'
  and column_name ~* '(sante|health|medic|diagnos|patient|symptom|traitement|treatment|ip_address)';

-- 12. Couvertures d'actualités non publiées restées dans public-site-media
--     (M15 : à l'archivage ou au retrait, l'API ramène la couverture dans
--     private-editorial, sauf si un autre contenu publié l'utilise)
select n.id as news_id, m.path
from public.news n
join public.media_assets m on m.id = n.cover_id
where n.status <> 'published'
  and m.bucket = 'public-site-media'
  and not exists (select 1 from public.news o
                  where o.cover_id = m.id and o.status = 'published')
  and not exists (select 1 from public.publications p
                  where p.cover_id = m.id and p.status = 'published');

-- 13. Droit DELETE de service_role sur les contenus éditoriaux (M7 : aucune
--     suppression physique, on archive ; § 15.2)
select c.relname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('pages', 'page_translations', 'institution_values', 'value_translations',
                    'governance_bodies', 'governance_translations', 'navigation_items',
                    'navigation_translations', 'expertise_domains', 'expertise_translations',
                    'services', 'service_translations', 'publications', 'publication_translations',
                    'news', 'news_translations', 'partnership_types', 'partnership_translations',
                    'partnership_axes', 'partnership_axis_translations', 'founder_profile',
                    'founder_translations')
  and has_table_privilege('service_role', c.oid, 'DELETE');

-- 14. Fonctions security definer sans search_path fixé, ou exécutables par
--     public (élévation de privilèges ; M7 : admin_users, purge_audit_logs)
select n.nspname, p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and p.prosecdef
  and (p.proconfig is null
       or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')
       or has_function_privilege('public', p.oid, 'EXECUTE'));

-- 15. Tables de traductions cherchées sans champ search_vector indexé en GIN
--     (M6, recherche globale : § 15.2, M23)
select t.relname
from (values ('page_translations'), ('expertise_translations'), ('service_translations'),
             ('publication_translations'), ('news_translations')) as v(relname)
join pg_class t on t.relname = v.relname
join pg_namespace n on n.oid = t.relnamespace and n.nspname = 'public'
where not exists (
  select 1
  from pg_index i
  join pg_class ic on ic.oid = i.indexrelid
  join pg_am am on am.oid = ic.relam
  join pg_attribute a on a.attrelid = t.oid and a.attnum = any (i.indkey)
  where i.indrelid = t.oid
    and am.amname = 'gin'
    and a.attname = 'search_vector'
);

-- 16. Fonctions de la recherche globale exécutables par public, anon ou
--     authenticated (M6 : search_site, search_text et search_config réservées
--     à service_role ; contrôle ciblé en plus des vérifications 9 et 10)
select p.proname, r.rolname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join (values ('public'), ('anon'), ('authenticated')) as r(rolname)
where n.nspname in ('public', 'private')
  and p.proname in ('search_site', 'search_text', 'search_config')
  and has_function_privilege(r.rolname, p.oid, 'EXECUTE');

-- 17. Colonnes de newsletter_subscribers qui garderaient un jeton en clair
--     (M8 : seules les empreintes SHA-256 sont stockées, colonnes *_hash)
select column_name
from information_schema.columns
where table_schema = 'private'
  and table_name = 'newsletter_subscribers'
  and column_name ~* 'token'
  and column_name !~ '_hash$';
