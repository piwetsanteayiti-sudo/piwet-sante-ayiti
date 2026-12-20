-- =============================================================================
-- PIWÈT SANTE AYITI — RLS : tables confidentielles et internes
-- Statut : BROUILLON, NON APPLIQUÉ. À intégrer dans les migrations.
-- Réf.   : cahier V2.0 § 17.2 ; politique-securite.md § 5.1 ;
--          threat-model.md M02 (contournement de NestJS via PostgREST)
--
-- Décision du 20/12/2026 : contact_messages, newsletter_subscribers,
-- admin_profiles et audit_logs sont créées dans le schéma `private`.
--
-- Règle : AUCUNE lecture ni écriture anonyme ou authentifiée directe.
--   * Verrou 1 — schéma : anon et authenticated n'ont aucun droit USAGE sur
--     `private` ; aucune de ses tables ne leur est atteignable.
--   * Verrou 2 — droits SQL : REVOKE ALL sur chaque table.
--   * Verrou 3 — RLS activée et AUCUNE politique.
--   * Seule l'API NestJS (service_role, côté serveur) accède à ces tables,
--     après contrôle du rôle (matrice-permissions.md).
--
-- Accès depuis NestJS : supabase-js passe par PostgREST. Pour utiliser
-- `supabase.schema('private')` côté serveur, ajouter `private` aux schémas
-- exposés de l'API (supabase/config.jsonc, section api, et réglage du projet).
-- Les verrous 1 à 3 restent alors la protection.
-- Alternative : connexion PostgreSQL directe du backend (pilote pg) pour ces
-- tables, sans exposer le schéma ; elle ajoute une chaîne de connexion secrète.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Schéma privé
-- -----------------------------------------------------------------------------
create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

-- Les tables créées plus tard dans `private` n'accordent rien à anon /
-- authenticated par défaut.
alter default privileges in schema private revoke all on tables    from public, anon, authenticated;
alter default privileges in schema private revoke all on sequences from public, anon, authenticated;
alter default privileges in schema private revoke all on functions from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Données personnelles : Confidentiel
-- -----------------------------------------------------------------------------
alter table private.contact_messages        enable row level security;
alter table private.newsletter_subscribers  enable row level security;

revoke all on private.contact_messages       from public, anon, authenticated;
revoke all on private.newsletter_subscribers from public, anon, authenticated;
grant select, insert, update, delete on private.contact_messages       to service_role;
grant select, insert, update, delete on private.newsletter_subscribers to service_role;

-- Aucune politique : POST /contact et POST /newsletter/subscriptions écrivent
-- via l'API (service_role), jamais directement depuis le navigateur.

-- -----------------------------------------------------------------------------
-- 2. Administration et traçabilité : Confidentiel
-- -----------------------------------------------------------------------------
alter table private.admin_profiles  enable row level security;
alter table private.audit_logs      enable row level security;

revoke all on private.admin_profiles from public, anon, authenticated;
revoke all on private.audit_logs     from public, anon, authenticated;
grant select, insert, update on private.admin_profiles to service_role;
-- Droits de service_role sur audit_logs : voir 03_audit_ajout_seul.sql.

-- Aucune politique : le rôle est lu par l'API à chaque requête protégée.
-- « Chaque utilisateur lit son propre profil » passe par GET /admin/me.

-- -----------------------------------------------------------------------------
-- 3. Métadonnées des médias : Interne (reste dans `public`)
--    Les fichiers publics sont servis par Storage (buckets publics) ; les
--    métadonnées (propriétaire, chemin des fichiers privés) ne sont pas publiques.
-- -----------------------------------------------------------------------------
alter table public.media_assets enable row level security;

revoke all on public.media_assets from anon, authenticated;

-- Aucune politique.
