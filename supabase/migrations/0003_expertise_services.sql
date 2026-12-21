-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0003 : domaines d'expertise et services (M2)
-- Réf. : cahier V2.0 § 7.1, 7.2, 7.3, § 15.1, § 16 ;
--        conception-uml-architecture-backend-securite.md (MLD) ;
--        matrice-permissions.md (listes fermées, note 3) ;
--        CLAUDE.md, règle 6 (RLS et politiques dans la même migration).
--
-- Tables : expertise_domains, services et leurs traductions. Même modèle
-- d'accès que 0001 et 0002 :
--   * l'API NestJS (service_role) ignore la RLS et filtre elle-même
--     status = 'published' sur les routes publiques ;
--   * anon ne lit que les contenus publiés (et leurs traductions) ;
--   * authenticated n'a aucun accès direct ; aucune politique d'écriture.
--
-- Écarts au MLD (décisions de la sous-étape 0 du module M2) :
--   * icon : clé d'une liste fermée d'icônes dessinées dans le frontend
--     (aucun fichier, aucune URL, aucun SVG saisi : règle 5) ;
--   * expertise_domains.image_id sans clé étrangère tant que media_assets
--     n'existe pas (ajoutée avec le module Média, M3) ; nul = aucune image ;
--   * traductions : short_description (texte de référence des cartes,
--     § 7.1 / 7.2) et description (fiche détaillée, texte riche à fournir),
--     plus les champs SEO des fiches ;
--   * slug unique et commun aux quatre langues ;
--   * search_vector (recherche plein texte) : ajouté avec le module M6.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Domaines d'expertise (§ 7.1) : liste fermée de 9, ordre administrable
-- -----------------------------------------------------------------------------
create table public.expertise_domains (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  icon         text not null
               check (icon in ('public-health', 'health-policy', 'health-economics',
                               'quality-management', 'medical-audit', 'health-services',
                               'health-communication', 'digital-health', 'scientific-research')),
  image_id     uuid,
  sort_order   integer not null default 0,
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint expertise_domains_publie_exige_date check (status <> 'published' or published_at is not null)
);

comment on column public.expertise_domains.image_id is
  'Image (media_assets) : clé étrangère ajoutée avec le module Média. Nul = aucune image.';

create index expertise_domains_status_idx on public.expertise_domains (status, sort_order);

-- description : texte riche assaini à l'enregistrement par l'API
-- (sanitize-html, règle 5) ; jamais affiché sans DOMPurify côté React.
create table public.expertise_translations (
  id                uuid primary key default gen_random_uuid(),
  domain_id         uuid not null references public.expertise_domains (id) on delete cascade,
  locale            text not null check (locale in ('ht', 'fr', 'es', 'en')),
  name              text not null check (char_length(name) between 1 and 120),
  short_description text check (char_length(short_description) <= 400),
  description       text check (char_length(description) <= 20000),
  seo_title         text check (char_length(seo_title) <= 70),
  seo_description   text check (char_length(seo_description) <= 160),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint expertise_translations_unique_locale unique (domain_id, locale)
);

-- -----------------------------------------------------------------------------
-- 2. Services institutionnels (§ 7.2) : liste fermée de 8, ordre administrable
-- -----------------------------------------------------------------------------
create table public.services (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  icon         text not null
               check (icon in ('consulting', 'research-studies', 'training',
                               'technical-assistance', 'program-evaluation',
                               'strategic-planning', 'quality-audit', 'health-innovation')),
  sort_order   integer not null default 0,
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint services_publie_exige_date check (status <> 'published' or published_at is not null)
);

create index services_status_idx on public.services (status, sort_order);

create table public.service_translations (
  id                uuid primary key default gen_random_uuid(),
  service_id        uuid not null references public.services (id) on delete cascade,
  locale            text not null check (locale in ('ht', 'fr', 'es', 'en')),
  title             text not null check (char_length(title) between 1 and 160),
  short_description text check (char_length(short_description) <= 400),
  description       text check (char_length(description) <= 20000),
  seo_title         text check (char_length(seo_title) <= 70),
  seo_description   text check (char_length(seo_description) <= 160),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint service_translations_unique_locale unique (service_id, locale)
);

-- Les contraintes unique (…_id, locale) créent l'index de lecture par langue.

-- -----------------------------------------------------------------------------
-- 3. Déclencheurs updated_at (fonction créée en 0001)
-- -----------------------------------------------------------------------------
create trigger expertise_domains_updated_at      before update on public.expertise_domains
  for each row execute function private.set_updated_at();
create trigger expertise_translations_updated_at before update on public.expertise_translations
  for each row execute function private.set_updated_at();
create trigger services_updated_at               before update on public.services
  for each row execute function private.set_updated_at();
create trigger service_translations_updated_at   before update on public.service_translations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. RLS — activation
-- -----------------------------------------------------------------------------
alter table public.expertise_domains      enable row level security;
alter table public.expertise_translations enable row level security;
alter table public.services               enable row level security;
alter table public.service_translations   enable row level security;

-- -----------------------------------------------------------------------------
-- 5. Droits SQL : anon en lecture (filtrée par la RLS), authenticated sans
--    accès direct, service_role pour l'API.
-- -----------------------------------------------------------------------------
revoke all on public.expertise_domains, public.expertise_translations,
              public.services, public.service_translations
  from anon, authenticated;

grant select on public.expertise_domains, public.expertise_translations,
                public.services, public.service_translations
  to anon;

grant select, insert, update, delete on public.expertise_domains, public.expertise_translations,
                                        public.services, public.service_translations
  to service_role;

-- -----------------------------------------------------------------------------
-- 6. Politiques : lecture anonyme des seuls contenus publiés
-- -----------------------------------------------------------------------------
create policy "anon lit les domaines publiés"
  on public.expertise_domains for select to anon
  using (status = 'published');

create policy "anon lit les traductions de domaines publiés"
  on public.expertise_translations for select to anon
  using (exists (select 1 from public.expertise_domains d
                 where d.id = domain_id and d.status = 'published'));

create policy "anon lit les services publiés"
  on public.services for select to anon
  using (status = 'published');

create policy "anon lit les traductions de services publiés"
  on public.service_translations for select to anon
  using (exists (select 1 from public.services s
                 where s.id = service_id and s.status = 'published'));

-- -----------------------------------------------------------------------------
-- 7. Données initiales (français uniquement ; HT, ES et EN à fournir, § 22)
--    Exigence confirmée : noms et descriptions de référence du § 7.1 et du
--    § 7.2, publiés. Descriptions détaillées des fiches : à fournir (vides).
-- -----------------------------------------------------------------------------
insert into public.expertise_domains (slug, icon, sort_order, status, published_at) values
  ('sante-publique',                'public-health',        10, 'published', now()),
  ('politique-sanitaire',           'health-policy',        20, 'published', now()),
  ('economie-de-la-sante',          'health-economics',     30, 'published', now()),
  ('gestion-de-la-qualite',         'quality-management',   40, 'published', now()),
  ('audit-medical',                 'medical-audit',        50, 'published', now()),
  ('gestion-des-services-de-sante', 'health-services',      60, 'published', now()),
  ('communication-sanitaire',       'health-communication', 70, 'published', now()),
  ('sante-numerique',               'digital-health',       80, 'published', now()),
  ('recherche-scientifique',        'scientific-research',  90, 'published', now())
on conflict (slug) do nothing;

insert into public.expertise_translations (domain_id, locale, name, short_description)
select d.id, 'fr', v.name, v.short_description
from (values
  ('sante-publique', 'Santé publique',
   'Promotion de la santé, prévention des maladies, épidémiologie et analyse des déterminants sociaux de la santé.'),
  ('politique-sanitaire', 'Politique sanitaire',
   'Analyse, formulation, planification et évaluation des politiques publiques de santé.'),
  ('economie-de-la-sante', 'Économie de la santé',
   'Financement de la santé, analyse des coûts, allocation des ressources, efficience et soutenabilité du système.'),
  ('gestion-de-la-qualite', 'Gestion de la qualité',
   'Évaluation, assurance et amélioration continue de la qualité des services de santé, y compris la sécurité des patients.'),
  ('audit-medical', 'Audit médical',
   'Évaluation des pratiques médicales, des processus de soins, du respect des normes et de la qualité de la prise en charge.'),
  ('gestion-des-services-de-sante', 'Gestion des services de santé',
   'Planification, organisation, administration et évaluation des établissements et des réseaux de soins.'),
  ('communication-sanitaire', 'Communication sanitaire',
   'Communication en santé, éducation sanitaire, campagnes de prévention et stratégies d''information des populations.'),
  ('sante-numerique', 'Santé numérique',
   'Transformation digitale, télémédecine, solutions technologiques, interopérabilité et innovation dans le système de santé.'),
  ('recherche-scientifique', 'Recherche scientifique',
   'Recherche en santé publique, épidémiologie, sciences sociales et évaluation de programmes pour produire des données probantes et orienter la décision.')
) as v (slug, name, short_description)
join public.expertise_domains d on d.slug = v.slug
on conflict (domain_id, locale) do nothing;

insert into public.services (slug, icon, sort_order, status, published_at) values
  ('conseil-et-consultation-technique',             'consulting',           10, 'published', now()),
  ('recherche-et-etudes-scientifiques',             'research-studies',     20, 'published', now()),
  ('formation-et-renforcement-des-capacites',       'training',             30, 'published', now()),
  ('assistance-technique-institutionnelle',         'technical-assistance', 40, 'published', now()),
  ('evaluation-des-programmes-et-projets-de-sante', 'program-evaluation',   50, 'published', now()),
  ('planification-et-analyse-strategique',          'strategic-planning',   60, 'published', now()),
  ('gestion-de-la-qualite-et-audit',                'quality-audit',        70, 'published', now()),
  ('innovation-et-developpement-sanitaire',         'health-innovation',    80, 'published', now())
on conflict (slug) do nothing;

insert into public.service_translations (service_id, locale, title, short_description)
select s.id, 'fr', v.title, v.short_description
from (values
  ('conseil-et-consultation-technique', 'Conseil et consultation technique',
   'Appui-conseil et expertise technique dans les domaines liés à la santé.'),
  ('recherche-et-etudes-scientifiques', 'Recherche et études scientifiques',
   'Réalisation ou accompagnement d''études, d''analyses et de travaux de recherche.'),
  ('formation-et-renforcement-des-capacites', 'Formation et renforcement des capacités',
   'Développement des connaissances et compétences des professionnels et des organisations.'),
  ('assistance-technique-institutionnelle', 'Assistance technique institutionnelle',
   'Accompagnement des institutions dans leurs démarches et activités liées à la santé.'),
  ('evaluation-des-programmes-et-projets-de-sante', 'Évaluation des programmes et projets de santé',
   'Appréciation des résultats, de la mise en œuvre et de la performance des interventions.'),
  ('planification-et-analyse-strategique', 'Planification et analyse stratégique',
   'Appui à la planification, à l''analyse et à l''orientation des actions et politiques.'),
  ('gestion-de-la-qualite-et-audit', 'Gestion de la qualité et audit',
   'Évaluation, assurance qualité et audit des services et pratiques.'),
  ('innovation-et-developpement-sanitaire', 'Innovation et développement sanitaire',
   'Exploration et accompagnement de solutions nouvelles pour le développement du système de santé.')
) as v (slug, title, short_description)
join public.services s on s.slug = v.slug
on conflict (service_id, locale) do nothing;
