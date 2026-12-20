-- =============================================================================
-- PIWÈT SANTE AYITI — RLS : tables confidentielles et internes
-- Statut : BROUILLON, NON APPLIQUÉ. À intégrer dans les migrations.
-- Réf.   : cahier V2.0 § 17.2 ; politique-securite.md § 5.1 ;
--          threat-model.md M02 (contournement de NestJS via PostgREST)
--
-- Règle : AUCUNE lecture ni écriture anonyme ou authentifiée directe.
--   * RLS activée et AUCUNE politique → tout accès anon / authenticated refusé.
--   * Les droits SQL sont aussi retirés (double verrou : même si une politique
--     permissive était ajoutée par erreur, la table resterait inaccessible).
--   * Seule l'API NestJS (service_role, côté serveur) accède à ces tables,
--     après contrôle du rôle (matrice-permissions.md).
--
-- Option proposée (à valider, politique-securite.md § 12) : déplacer ces tables
-- dans un schéma `private` non exposé par l'API REST Supabase. Les instructions
-- ci-dessous restent valables dans ce cas (remplacer `public.` par `private.`).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Données personnelles : Confidentiel
-- -----------------------------------------------------------------------------
alter table public.contact_messages        enable row level security;
alter table public.newsletter_subscribers  enable row level security;

revoke all on public.contact_messages       from anon, authenticated;
revoke all on public.newsletter_subscribers from anon, authenticated;

-- Aucune politique : POST /contact et POST /newsletter/subscriptions écrivent
-- via l'API (service_role), jamais directement depuis le navigateur.

-- -----------------------------------------------------------------------------
-- 2. Administration et traçabilité : Confidentiel
-- -----------------------------------------------------------------------------
alter table public.admin_profiles  enable row level security;
alter table public.audit_logs      enable row level security;

revoke all on public.admin_profiles from anon, authenticated;
revoke all on public.audit_logs     from anon, authenticated;

-- Aucune politique : le rôle est lu par l'API à chaque requête protégée.
-- « Chaque utilisateur lit son propre profil » passe par GET /admin/me.

-- -----------------------------------------------------------------------------
-- 3. Métadonnées des médias : Interne
--    Les fichiers publics sont servis par Storage (buckets publics) ; les
--    métadonnées (propriétaire, chemin des fichiers privés) ne sont pas publiques.
-- -----------------------------------------------------------------------------
alter table public.media_assets enable row level security;

revoke all on public.media_assets from anon, authenticated;

-- Aucune politique.
