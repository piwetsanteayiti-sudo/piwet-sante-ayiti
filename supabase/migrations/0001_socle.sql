-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0001 : socle (module M0)
-- Réf. : cahier V2.0 § 4.1, § 9.4, § 15, § 17.2 ;
--        docs/05-architecture-securite/politique-securite.md § 5 et § 7 ;
--        supabase/policies/rls/ (brouillons intégrés ici pour les tables M0) ;
--        CLAUDE.md, règle 6 (RLS et politiques dans la même migration).
--
-- Modèle d'accès :
--   * L'API NestJS utilise la clé service_role (côté serveur uniquement) : elle
--     ignore la RLS. Les filtres « publié » et les rôles sont appliqués par NestJS.
--   * La RLS protège l'accès direct à PostgREST avec la clé publique :
--     anon ne lit que les contenus publics ; authenticated n'a aucun accès direct.
--   * Aucune politique d'écriture pour anon ni authenticated.
--   * admin_profiles et audit_logs sont dans le schéma `private` (décision du
--     20/12/2026) : aucun droit pour anon ni authenticated, RLS sans politique.
--
-- Vérification : supabase/policies/rls/99_verifications.sql doit renvoyer
-- zéro ligne après application.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Extensions
-- -----------------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;

-- -----------------------------------------------------------------------------
-- 1. Schéma privé (tables confidentielles)
-- -----------------------------------------------------------------------------
create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

alter default privileges in schema private revoke all on tables    from public, anon, authenticated;
alter default privileges in schema private revoke all on sequences from public, anon, authenticated;
alter default privileges in schema private revoke all on functions from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Fonction de mise à jour de updated_at
--    Dans `private` : non exposée par PostgREST. search_path vide (pas de
--    détournement par un objet homonyme).
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Paramètres du site (une seule ligne)
-- -----------------------------------------------------------------------------
create table public.site_settings (
  id             uuid primary key default gen_random_uuid(),
  singleton      boolean not null default true unique check (singleton),
  site_name      text not null check (char_length(site_name) between 1 and 120),
  default_locale text not null default 'ht' check (default_locale in ('ht', 'fr', 'es', 'en')),
  email          text not null check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phones         text[] not null default '{}'
                 check (cardinality(phones) <= 5),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table public.site_settings is
  'Paramètres publics du site (une ligne). Aucun paramètre non public ici : le mettre dans une table privée.';

-- -----------------------------------------------------------------------------
-- 4. Réseaux sociaux
--    URL en https uniquement ; un lien n'est visible que si son URL est fournie.
-- -----------------------------------------------------------------------------
create table public.social_links (
  id         uuid primary key default gen_random_uuid(),
  network    text not null unique
             check (network in ('facebook', 'instagram', 'x', 'tiktok', 'linkedin')),
  url        text check (url is null or url ~ '^https://[^[:space:]]+$'),
  sort_order integer not null default 0,
  visible    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_links_visible_exige_url check (not visible or url is not null)
);

-- -----------------------------------------------------------------------------
-- 5. Navigation et traductions des libellés
--    route : chemin sans préfixe de langue (le frontend ajoute /ht, /fr…).
--    route nulle = entrée de regroupement (menu parent sans page).
-- -----------------------------------------------------------------------------
create table public.navigation_items (
  id         uuid primary key default gen_random_uuid(),
  parent_id  uuid references public.navigation_items (id) on delete restrict,
  route      text unique check (route is null or route ~ '^/[a-z0-9/-]*$'),
  sort_order integer not null default 0,
  visible    boolean not null default true,
  status     text not null default 'draft'
             check (status in ('draft', 'review', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint navigation_items_pas_son_propre_parent check (parent_id is null or parent_id <> id)
);

create index navigation_items_parent_idx on public.navigation_items (parent_id);

create table public.navigation_translations (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid not null references public.navigation_items (id) on delete cascade,
  locale     text not null check (locale in ('ht', 'fr', 'es', 'en')),
  label      text not null check (char_length(label) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint navigation_translations_unique_locale unique (item_id, locale)
);

-- -----------------------------------------------------------------------------
-- 6. Profils d'administration (Confidentiel, schéma private)
--    Le rôle et is_active sont lus par l'API à chaque requête protégée.
--    Suppression d'un compte : désactiver (is_active = false) plutôt que
--    supprimer, pour conserver le lien avec le journal d'audit.
-- -----------------------------------------------------------------------------
create table private.admin_profiles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references auth.users (id) on delete restrict,
  role       text not null check (role in ('admin', 'editor', 'translator')),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 7. Journal d'audit (Confidentiel, schéma private, ajout seul)
--    actor_id nul = action système. Aucune donnée personnelle de visiteur,
--    aucun secret dans metadata (politique-securite.md § 8.3).
-- -----------------------------------------------------------------------------
create table private.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references private.admin_profiles (id) on delete restrict,
  action      text not null check (action ~ '^[a-z_]+(\.[a-z_]+)*$'),
  resource    text not null check (char_length(resource) between 1 and 80),
  resource_id uuid,
  metadata    jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at  timestamptz not null default now()
);

create index audit_logs_created_at_idx on private.audit_logs (created_at);
create index audit_logs_actor_idx      on private.audit_logs (actor_id);
create index audit_logs_resource_idx   on private.audit_logs (resource, resource_id);

-- -----------------------------------------------------------------------------
-- 8. Déclencheurs updated_at
-- -----------------------------------------------------------------------------
create trigger site_settings_updated_at           before update on public.site_settings
  for each row execute function private.set_updated_at();
create trigger social_links_updated_at            before update on public.social_links
  for each row execute function private.set_updated_at();
create trigger navigation_items_updated_at        before update on public.navigation_items
  for each row execute function private.set_updated_at();
create trigger navigation_translations_updated_at before update on public.navigation_translations
  for each row execute function private.set_updated_at();
create trigger admin_profiles_updated_at          before update on private.admin_profiles
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. RLS — activation sur toutes les tables
-- -----------------------------------------------------------------------------
alter table public.site_settings           enable row level security;
alter table public.social_links            enable row level security;
alter table public.navigation_items        enable row level security;
alter table public.navigation_translations enable row level security;
alter table private.admin_profiles         enable row level security;
alter table private.audit_logs             enable row level security;

-- -----------------------------------------------------------------------------
-- 10. Droits SQL
-- -----------------------------------------------------------------------------
-- Tables publiques : anon en lecture seule (filtrée par la RLS),
-- authenticated sans accès direct, service_role pour l'API.
revoke all on public.site_settings, public.social_links,
              public.navigation_items, public.navigation_translations
  from anon, authenticated;

grant select on public.site_settings, public.social_links,
                public.navigation_items, public.navigation_translations
  to anon;

grant select, insert, update, delete on public.site_settings, public.social_links,
                                        public.navigation_items, public.navigation_translations
  to service_role;

-- Tables privées : aucun droit pour public, anon, authenticated.
revoke all on private.admin_profiles, private.audit_logs from public, anon, authenticated;

-- admin_profiles : pas de DELETE (désactivation à la place).
grant select, insert, update on private.admin_profiles to service_role;

-- audit_logs : ajout seul, même pour service_role (une clé volée ne peut pas
-- effacer l'historique). Purge planifiée par le rôle propriétaire (12 mois).
revoke update, delete, truncate on private.audit_logs from service_role;
grant  select, insert            on private.audit_logs to   service_role;

-- -----------------------------------------------------------------------------
-- 11. Politiques (lecture anonyme des seuls contenus publics)
--     Aucune politique sur admin_profiles ni audit_logs.
-- -----------------------------------------------------------------------------
create policy "anon lit les paramètres du site"
  on public.site_settings for select to anon
  using (true);

create policy "anon lit les réseaux sociaux visibles"
  on public.social_links for select to anon
  using (visible = true);

create policy "anon lit la navigation publiée"
  on public.navigation_items for select to anon
  using (status = 'published' and visible = true);

create policy "anon lit les traductions de navigation publiées"
  on public.navigation_translations for select to anon
  using (exists (select 1 from public.navigation_items n
                 where n.id = item_id and n.status = 'published' and n.visible = true));

-- -----------------------------------------------------------------------------
-- 12. Données initiales (nécessaires dans tous les environnements)
-- -----------------------------------------------------------------------------
-- Coordonnées : e-mail du cahier § 9.4 ; téléphones confirmés par l'institution
-- le 21/12/2026 (le § 9.4 contenait une coquille sur le second numéro).
-- Format d'affichage conservé ; le frontend dérive le lien tel: (+50933846346,
-- +19129151830) en ne gardant que « + » et les chiffres.
insert into public.site_settings (site_name, default_locale, email, phones)
values ('PIWÈT SANTE AYITI', 'ht', 'piwetsanteayiti@gmail.com',
        array['+(509) 33 84 6346', '+1 (912) 915 1830'])
on conflict (singleton) do nothing;

-- Réseaux sociaux : URL à fournir (§ 22) ; invisibles tant qu'elles manquent.
insert into public.social_links (network, url, sort_order, visible) values
  ('facebook',  null, 10, false),
  ('instagram', null, 20, false),
  ('x',         null, 30, false),
  ('tiktok',    null, 40, false),
  ('linkedin',  null, 50, false)
on conflict (network) do nothing;

-- Navigation : rubriques et routes du § 4.1 (routes séparées, § 4.2).
insert into public.navigation_items (route, sort_order, visible, status) values
  ('/',             10, true, 'published'),
  ('/a-propos',     20, true, 'published'),
  ('/expertise',    30, true, 'published'),
  ('/services',     40, true, 'published'),
  ('/recherche',    50, true, 'published'),
  ('/publications', 60, true, 'published'),
  ('/partenariats', 70, true, 'published'),
  ('/actualites',   80, true, 'published'),
  ('/contact',      90, true, 'published'),
  ('/fondateur',   100, true, 'published')
on conflict (route) do nothing;

-- Libellés : FR = intitulés du § 4.1 ; HT = seuls intitulés attestés par le
-- guide initial (§ 4.2). Les autres traductions HT, ES et EN sont à fournir
-- par l'institution (§ 22) : elles ne sont pas inventées ici.
insert into public.navigation_translations (item_id, locale, label)
select n.id, v.locale, v.label
from (values
  ('/',             'fr', 'Accueil'),
  ('/a-propos',     'fr', 'À propos de nous'),
  ('/expertise',    'fr', 'Domaines d''expertise'),
  ('/services',     'fr', 'Nos services'),
  ('/recherche',    'fr', 'Recherche'),
  ('/publications', 'fr', 'Publications'),
  ('/partenariats', 'fr', 'Partenariats'),
  ('/actualites',   'fr', 'Actualités'),
  ('/contact',      'fr', 'Contact'),
  ('/fondateur',    'fr', 'Profil du fondateur'),
  ('/recherche',    'ht', 'Rechèch'),
  ('/publications', 'ht', 'Piblikasyon'),
  ('/partenariats', 'ht', 'Patenarya'),
  ('/contact',      'ht', 'Kontakte Nou')
) as v (route, locale, label)
join public.navigation_items n on n.route = v.route
on conflict (item_id, locale) do nothing;
