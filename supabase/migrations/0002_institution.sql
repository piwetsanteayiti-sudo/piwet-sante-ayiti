-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0002 : institution (module M1)
-- Réf. : cahier V2.0 § 2.2 à 2.7, § 5.2, § 6, § 15.1, § 15.2 ;
--        conception-uml-architecture-backend-securite.md (MLD) ;
--        CLAUDE.md, règle 6 (RLS et politiques dans la même migration).
--
-- Tables : pages, institution_values, governance_bodies, founder_profile et
-- leurs traductions. Même modèle d'accès que 0001 :
--   * l'API NestJS (service_role) ignore la RLS et filtre elle-même
--     status = 'published' sur les routes publiques ;
--   * anon ne lit que les contenus publiés (et leurs traductions) ;
--   * authenticated n'a aucun accès direct ; aucune politique d'écriture.
--
-- Écarts au MLD, choisis pour les données initiales et l'administration :
--   * `code` (identifiant stable, unique) sur institution_values et
--     governance_bodies : seed idempotent et repère pour l'administration ;
--   * founder_profile : ligne unique (singleton, matrice des permissions,
--     note 5) ; portrait_id sans clé étrangère tant que media_assets n'existe
--     pas (ajoutée avec le module Média) ;
--   * founder_translations : short_bio (biographie courte, § 6.2) et
--     biography (biographie complète, à fournir) ;
--   * search_vector (recherche plein texte) : ajouté avec le module Recherche
--     (M6), unaccent n'étant pas IMMUTABLE pour une colonne générée.
--
-- Contenus « À valider » (§ 2.6, § 2.7, § 6.2) : enregistrés en 'draft',
-- jamais renvoyés au public tant que l'institution ne les a pas validés.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Pages institutionnelles
--    page_type : home (accueil), about (page À propos), about_section
--    (histoire, mission, vision, nature, introduction de la gouvernance),
--    standard (autres pages génériques).
-- -----------------------------------------------------------------------------
create table public.pages (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  page_type    text not null default 'standard'
               check (page_type in ('home', 'about', 'about_section', 'standard')),
  sort_order   integer not null default 0,
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint pages_publie_exige_date check (status <> 'published' or published_at is not null)
);

create index pages_status_idx on public.pages (status, page_type, sort_order);

-- body : texte riche assaini à l'enregistrement par l'API (sanitize-html,
-- CLAUDE.md règle 5) ; jamais affiché sans DOMPurify côté React.
create table public.page_translations (
  id              uuid primary key default gen_random_uuid(),
  page_id         uuid not null references public.pages (id) on delete cascade,
  locale          text not null check (locale in ('ht', 'fr', 'es', 'en')),
  title           text not null check (char_length(title) between 1 and 200),
  summary         text check (char_length(summary) <= 1000),
  body            text check (char_length(body) <= 50000),
  seo_title       text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 160),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint page_translations_unique_locale unique (page_id, locale)
);

-- -----------------------------------------------------------------------------
-- 2. Valeurs institutionnelles (§ 2.5)
--    icon : clé d'une icône du frontend (aucun fichier ni URL saisi).
-- -----------------------------------------------------------------------------
create table public.institution_values (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(code) <= 60),
  icon         text not null
               check (icon in ('equity', 'community', 'transparency', 'ethics',
                               'innovation', 'quality', 'rights')),
  sort_order   integer not null default 0,
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint institution_values_publie_exige_date check (status <> 'published' or published_at is not null)
);

create index institution_values_status_idx on public.institution_values (status, sort_order);

create table public.value_translations (
  id          uuid primary key default gen_random_uuid(),
  value_id    uuid not null references public.institution_values (id) on delete cascade,
  locale      text not null check (locale in ('ht', 'fr', 'es', 'en')),
  label       text not null check (char_length(label) between 1 and 80),
  description text check (char_length(description) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint value_translations_unique_locale unique (value_id, locale)
);

-- -----------------------------------------------------------------------------
-- 3. Gouvernance (§ 2.7) : organes et hiérarchie (parent_id)
-- -----------------------------------------------------------------------------
create table public.governance_bodies (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(code) <= 60),
  parent_id    uuid references public.governance_bodies (id) on delete restrict,
  sort_order   integer not null default 0,
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint governance_bodies_pas_son_propre_parent check (parent_id is null or parent_id <> id),
  constraint governance_bodies_publie_exige_date check (status <> 'published' or published_at is not null)
);

create index governance_bodies_parent_idx on public.governance_bodies (parent_id);
create index governance_bodies_status_idx on public.governance_bodies (status, sort_order);

create table public.governance_translations (
  id          uuid primary key default gen_random_uuid(),
  body_id     uuid not null references public.governance_bodies (id) on delete cascade,
  locale      text not null check (locale in ('ht', 'fr', 'es', 'en')),
  name        text not null check (char_length(name) between 1 and 120),
  role        text check (char_length(role) <= 120),
  description text check (char_length(description) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint governance_translations_unique_locale unique (body_id, locale)
);

-- -----------------------------------------------------------------------------
-- 4. Profil du fondateur (§ 6.2) : une seule ligne, créée ici, jamais créée
--    ni supprimée depuis l'interface (matrice des permissions, note 5).
-- -----------------------------------------------------------------------------
create table public.founder_profile (
  id           uuid primary key default gen_random_uuid(),
  singleton    boolean not null default true unique check (singleton),
  full_name    text not null check (char_length(full_name) between 1 and 120),
  portrait_id  uuid,
  profile_url  text check (profile_url is null or profile_url ~ '^https://[^[:space:]]+$'),
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint founder_profile_publie_exige_date check (status <> 'published' or published_at is not null)
);

comment on column public.founder_profile.portrait_id is
  'Portrait (media_assets) : clé étrangère ajoutée avec le module Média. Nul = visuel neutre.';

create table public.founder_translations (
  id         uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.founder_profile (id) on delete cascade,
  locale     text not null check (locale in ('ht', 'fr', 'es', 'en')),
  role       text not null check (char_length(role) between 1 and 160),
  education  text[] not null default '{}'
             check (cardinality(education) <= 10
                    and array_position(education, null) is null),
  short_bio  text check (char_length(short_bio) <= 600),
  biography  text check (char_length(biography) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint founder_translations_unique_locale unique (founder_id, locale)
);

-- -----------------------------------------------------------------------------
-- 5. Déclencheurs updated_at (fonction créée en 0001)
-- -----------------------------------------------------------------------------
create trigger pages_updated_at                   before update on public.pages
  for each row execute function private.set_updated_at();
create trigger page_translations_updated_at       before update on public.page_translations
  for each row execute function private.set_updated_at();
create trigger institution_values_updated_at      before update on public.institution_values
  for each row execute function private.set_updated_at();
create trigger value_translations_updated_at      before update on public.value_translations
  for each row execute function private.set_updated_at();
create trigger governance_bodies_updated_at       before update on public.governance_bodies
  for each row execute function private.set_updated_at();
create trigger governance_translations_updated_at before update on public.governance_translations
  for each row execute function private.set_updated_at();
create trigger founder_profile_updated_at         before update on public.founder_profile
  for each row execute function private.set_updated_at();
create trigger founder_translations_updated_at    before update on public.founder_translations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. RLS — activation
-- -----------------------------------------------------------------------------
alter table public.pages                   enable row level security;
alter table public.page_translations       enable row level security;
alter table public.institution_values      enable row level security;
alter table public.value_translations      enable row level security;
alter table public.governance_bodies       enable row level security;
alter table public.governance_translations enable row level security;
alter table public.founder_profile         enable row level security;
alter table public.founder_translations    enable row level security;

-- -----------------------------------------------------------------------------
-- 7. Droits SQL : anon en lecture (filtrée par la RLS), authenticated sans
--    accès direct, service_role pour l'API (pas de DELETE sur le fondateur).
-- -----------------------------------------------------------------------------
revoke all on public.pages, public.page_translations,
              public.institution_values, public.value_translations,
              public.governance_bodies, public.governance_translations,
              public.founder_profile, public.founder_translations
  from anon, authenticated;

grant select on public.pages, public.page_translations,
                public.institution_values, public.value_translations,
                public.governance_bodies, public.governance_translations,
                public.founder_profile, public.founder_translations
  to anon;

grant select, insert, update, delete on public.pages, public.page_translations,
                                        public.institution_values, public.value_translations,
                                        public.governance_bodies, public.governance_translations,
                                        public.founder_translations
  to service_role;

revoke all on public.founder_profile from service_role;
grant select, update on public.founder_profile to service_role;

-- -----------------------------------------------------------------------------
-- 8. Politiques : lecture anonyme des seuls contenus publiés
-- -----------------------------------------------------------------------------
create policy "anon lit les pages publiées"
  on public.pages for select to anon
  using (status = 'published');

create policy "anon lit les traductions de pages publiées"
  on public.page_translations for select to anon
  using (exists (select 1 from public.pages p
                 where p.id = page_id and p.status = 'published'));

create policy "anon lit les valeurs publiées"
  on public.institution_values for select to anon
  using (status = 'published');

create policy "anon lit les traductions de valeurs publiées"
  on public.value_translations for select to anon
  using (exists (select 1 from public.institution_values v
                 where v.id = value_id and v.status = 'published'));

create policy "anon lit la gouvernance publiée"
  on public.governance_bodies for select to anon
  using (status = 'published');

create policy "anon lit les traductions de gouvernance publiées"
  on public.governance_translations for select to anon
  using (exists (select 1 from public.governance_bodies g
                 where g.id = body_id and g.status = 'published'));

create policy "anon lit le profil du fondateur publié"
  on public.founder_profile for select to anon
  using (status = 'published');

create policy "anon lit les traductions du fondateur publié"
  on public.founder_translations for select to anon
  using (exists (select 1 from public.founder_profile f
                 where f.id = founder_id and f.status = 'published'));

-- -----------------------------------------------------------------------------
-- 9. Données initiales (français uniquement ; HT, ES et EN à fournir, § 22)
-- -----------------------------------------------------------------------------
-- Pages. Exigence confirmée (publiées) : accueil § 5.2, introduction de la
-- page À propos (maquette), histoire § 2.2, mission § 2.3, vision § 2.4.
-- À valider (brouillons) : nature § 2.6 (validation juridique), introduction
-- de la gouvernance (maquette, § 2.7).
insert into public.pages (slug, page_type, sort_order, status, published_at) values
  ('accueil',      'home',          0,  'published', now()),
  ('a-propos',     'about',         0,  'published', now()),
  ('histoire',     'about_section', 10, 'published', now()),
  ('mission',      'about_section', 20, 'published', now()),
  ('vision',       'about_section', 30, 'published', now()),
  ('nature',       'about_section', 40, 'draft',     null),
  ('gouvernance',  'about_section', 50, 'draft',     null)
on conflict (slug) do nothing;

insert into public.page_translations (page_id, locale, title, summary, body)
select p.id, 'fr', v.title, v.summary, v.body
from (values
  ('accueil',
   'La connaissance pour transformer la santé.',
   'Nous mettons l''expertise, la recherche et l''innovation au service du renforcement du système de santé haïtien.',
   null),
  ('a-propos',
   'À propos de nous',
   'Découvrez Piwèt Sante Ayiti, notre histoire, notre mission, notre vision, nos valeurs et notre engagement pour le renforcement du système de santé en Haïti.',
   null),
  ('histoire',
   'Notre histoire',
   null,
   'Piwèt Sante Ayiti est née de la volonté de contribuer, par l''expertise, la recherche et l''innovation, à un système de santé haïtien plus résilient, équitable et centré sur les besoins de la population.'),
  ('mission',
   'Notre mission',
   null,
   'Contribuer au renforcement du système de santé haïtien à travers la consultation, la recherche, la formation, l''innovation et la gestion sanitaire, en promouvant l''accès équitable à des services de santé de qualité.'),
  ('vision',
   'Notre vision',
   null,
   'Devenir une organisation de référence en Haïti et dans la Caraïbe en matière d''analyse, de recherche, de conseil et d''innovation en santé publique.'),
  ('nature',
   'Nature de l''organisation',
   null,
   'Piwèt Sante Ayiti est une organisation sociale et technique à but non lucratif, indépendante, apolitique et ouverte à la coopération nationale et internationale, œuvrant dans le domaine de la santé publique et du développement sanitaire.'),
  ('gouvernance',
   'Notre gouvernance',
   'Notre organisation repose sur une gouvernance participative, transparente et orientée vers l''atteinte de notre mission.',
   null)
) as v (slug, title, summary, body)
join public.pages p on p.slug = v.slug
on conflict (page_id, locale) do nothing;

-- Valeurs (§ 2.5, exigence confirmée) : libellés seulement. La colonne
-- « traduction opérationnelle » du cahier guide la rédaction ; ce n'est pas
-- un texte public (description laissée vide).
insert into public.institution_values (code, icon, sort_order, status, published_at) values
  ('equite-en-sante',            'equity',       10, 'published', now()),
  ('engagement-social',          'community',    20, 'published', now()),
  ('transparence-redevabilite',  'transparency', 30, 'published', now()),
  ('ethique-professionnelle',    'ethics',       40, 'published', now()),
  ('innovation-responsable',     'innovation',   50, 'published', now()),
  ('qualite-amelioration',       'quality',      60, 'published', now()),
  ('droits-humains',             'rights',       70, 'published', now())
on conflict (code) do nothing;

insert into public.value_translations (value_id, locale, label)
select v.id, 'fr', t.label
from (values
  ('equite-en-sante',           'Équité en santé'),
  ('engagement-social',         'Engagement social'),
  ('transparence-redevabilite', 'Transparence et redevabilité'),
  ('ethique-professionnelle',   'Éthique professionnelle'),
  ('innovation-responsable',    'Innovation responsable'),
  ('qualite-amelioration',      'Qualité et amélioration continue'),
  ('droits-humains',            'Respect des droits humains')
) as t (code, label)
join public.institution_values v on v.code = t.code
on conflict (value_id, locale) do nothing;

-- Gouvernance (§ 2.7, À valider) : brouillons. Hiérarchie de la maquette :
-- les trois organes sont rattachés à l'Assemblée générale.
insert into public.governance_bodies (code, parent_id, sort_order, status) values
  ('assemblee-generale', null, 10, 'draft')
on conflict (code) do nothing;

insert into public.governance_bodies (code, parent_id, sort_order, status)
select v.code, ag.id, v.sort_order, 'draft'
from (values
  ('conseil-administration', 20),
  ('direction-executive',    30),
  ('comites-techniques',     40)
) as v (code, sort_order)
cross join (select id from public.governance_bodies where code = 'assemblee-generale') ag
on conflict (code) do nothing;

insert into public.governance_translations (body_id, locale, name, role)
select g.id, 'fr', v.name, v.role
from (values
  ('assemblee-generale',     'Assemblée générale',       'Organe suprême'),
  ('conseil-administration', 'Conseil d''administration', 'Orientation et contrôle'),
  ('direction-executive',    'Direction exécutive',      'Mise en œuvre'),
  ('comites-techniques',     'Comités techniques',       'Appui spécialisé')
) as v (code, name, role)
join public.governance_bodies g on g.code = v.code
on conflict (body_id, locale) do nothing;

-- Fondateur (§ 6.2, À valider : orthographe, diplômes, biographie complète,
-- photo officielle) : brouillon, sans portrait ni lien de profil.
insert into public.founder_profile (full_name, status)
values ('Guivemy-Fédelson SIJUSTE', 'draft')
on conflict (singleton) do nothing;

insert into public.founder_translations (founder_id, locale, role, education, short_bio)
select f.id, 'fr',
       'Fondateur – Président-Directeur Général',
       array['Licence en Gestion des Services de Santé',
             'Technicien universitaire en Pratiques cardiologiques',
             'Master en Santé publique (en cours)'],
       'Spécialiste en gestion des services de santé, en santé publique et en projets sanitaires ; à l''origine de la vision stratégique de PIWÈT SANTE AYITI.'
from public.founder_profile f
on conflict (founder_id, locale) do nothing;
