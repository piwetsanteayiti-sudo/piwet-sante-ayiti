-- =============================================================================
-- PIWÈT SANTE AYITI — RLS : contenus publics
-- Statut : BROUILLON, NON APPLIQUÉ. À intégrer dans les migrations
--          (supabase/migrations/) dans la même migration que la création des tables.
-- Réf.   : cahier V2.0 § 15.1, § 17.2 ; docs/05-architecture-securite/
--          politique-securite.md § 7 ; auth-rbac/matrice-permissions.md
--
-- Modèle d'accès :
--   * L'API NestJS utilise la clé service_role, qui ignore la RLS. Les droits des
--     rôles admin (Traducteur, Éditeur, Administrateur) sont donc appliqués par
--     NestJS (guards + filtres), pas par ces politiques.
--   * La RLS est la seconde barrière contre l'accès direct à l'API REST Supabase
--     (PostgREST) avec la clé publique (anon).
--   * anon : lecture des seuls contenus publiés (status = 'published').
--   * authenticated : AUCUNE politique → aucun accès direct. Le personnel passe
--     par l'API.
--   * Aucune politique INSERT / UPDATE / DELETE pour aucun rôle.
--
-- Les noms de tables et de colonnes suivent le MLD de
-- conception-uml-architecture-backend-securite.md.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Activation de la RLS sur toutes les tables de contenu et de traduction
-- -----------------------------------------------------------------------------
alter table public.site_settings                  enable row level security;
alter table public.social_links                   enable row level security;
alter table public.navigation_items               enable row level security;
alter table public.navigation_item_translations   enable row level security;
alter table public.pages                          enable row level security;
alter table public.page_translations              enable row level security;
alter table public.institution_values             enable row level security;
alter table public.value_translations             enable row level security;
alter table public.governance_bodies              enable row level security;
alter table public.governance_translations        enable row level security;
alter table public.expertise_domains              enable row level security;
alter table public.expertise_translations         enable row level security;
alter table public.services                       enable row level security;
alter table public.service_translations           enable row level security;
alter table public.research_topics                enable row level security;
alter table public.research_translations          enable row level security;
alter table public.publications                   enable row level security;
alter table public.publication_translations       enable row level security;
alter table public.news                           enable row level security;
alter table public.news_translations              enable row level security;
alter table public.partnership_types              enable row level security;
alter table public.partnership_translations       enable row level security;
alter table public.partnership_axes               enable row level security;
alter table public.partnership_axis_translations  enable row level security;
alter table public.founder_profile                enable row level security;
alter table public.founder_translations           enable row level security;

-- -----------------------------------------------------------------------------
-- 2. Droits SQL : anon en lecture seule, authenticated sans accès direct
--    (la RLS filtre ensuite les lignes visibles par anon)
-- -----------------------------------------------------------------------------
revoke insert, update, delete, truncate on
  public.site_settings, public.social_links,
  public.navigation_items, public.navigation_item_translations,
  public.pages, public.page_translations,
  public.institution_values, public.value_translations,
  public.governance_bodies, public.governance_translations,
  public.expertise_domains, public.expertise_translations,
  public.services, public.service_translations,
  public.research_topics, public.research_translations,
  public.publications, public.publication_translations,
  public.news, public.news_translations,
  public.partnership_types, public.partnership_translations,
  public.partnership_axes, public.partnership_axis_translations,
  public.founder_profile, public.founder_translations
from anon, authenticated;

revoke all on
  public.site_settings, public.social_links,
  public.navigation_items, public.navigation_item_translations,
  public.pages, public.page_translations,
  public.institution_values, public.value_translations,
  public.governance_bodies, public.governance_translations,
  public.expertise_domains, public.expertise_translations,
  public.services, public.service_translations,
  public.research_topics, public.research_translations,
  public.publications, public.publication_translations,
  public.news, public.news_translations,
  public.partnership_types, public.partnership_translations,
  public.partnership_axes, public.partnership_axis_translations,
  public.founder_profile, public.founder_translations
from authenticated;

grant select on
  public.site_settings, public.social_links,
  public.navigation_items, public.navigation_item_translations,
  public.pages, public.page_translations,
  public.institution_values, public.value_translations,
  public.governance_bodies, public.governance_translations,
  public.expertise_domains, public.expertise_translations,
  public.services, public.service_translations,
  public.research_topics, public.research_translations,
  public.publications, public.publication_translations,
  public.news, public.news_translations,
  public.partnership_types, public.partnership_translations,
  public.partnership_axes, public.partnership_axis_translations,
  public.founder_profile, public.founder_translations
to anon;

-- -----------------------------------------------------------------------------
-- 3. Paramètres : publics par nature (§ 15.1)
--    Si un paramètre non public est ajouté à site_settings, le déplacer dans
--    une table privée plutôt que d'élargir cette politique.
-- -----------------------------------------------------------------------------
drop policy if exists "anon lit les paramètres du site" on public.site_settings;
create policy "anon lit les paramètres du site"
  on public.site_settings for select to anon
  using (true);

drop policy if exists "anon lit les réseaux sociaux visibles" on public.social_links;
create policy "anon lit les réseaux sociaux visibles"
  on public.social_links for select to anon
  using (visible = true);

-- -----------------------------------------------------------------------------
-- 4. Contenus : lecture anonyme uniquement si status = 'published'
-- -----------------------------------------------------------------------------
drop policy if exists "anon lit la navigation publiée" on public.navigation_items;
create policy "anon lit la navigation publiée"
  on public.navigation_items for select to anon
  using (status = 'published' and visible = true);

drop policy if exists "anon lit les pages publiées" on public.pages;
create policy "anon lit les pages publiées"
  on public.pages for select to anon
  using (status = 'published');

drop policy if exists "anon lit les valeurs publiées" on public.institution_values;
create policy "anon lit les valeurs publiées"
  on public.institution_values for select to anon
  using (status = 'published');

drop policy if exists "anon lit la gouvernance publiée" on public.governance_bodies;
create policy "anon lit la gouvernance publiée"
  on public.governance_bodies for select to anon
  using (status = 'published');

drop policy if exists "anon lit les domaines publiés" on public.expertise_domains;
create policy "anon lit les domaines publiés"
  on public.expertise_domains for select to anon
  using (status = 'published');

drop policy if exists "anon lit les services publiés" on public.services;
create policy "anon lit les services publiés"
  on public.services for select to anon
  using (status = 'published');

drop policy if exists "anon lit les axes de recherche publiés" on public.research_topics;
create policy "anon lit les axes de recherche publiés"
  on public.research_topics for select to anon
  using (status = 'published');

-- Publications et actualités : la date de publication doit aussi être atteinte
-- (prend en charge la programmation des actualités, cahier § 11.1).
drop policy if exists "anon lit les publications publiées" on public.publications;
create policy "anon lit les publications publiées"
  on public.publications for select to anon
  using (status = 'published' and published_at <= now());

drop policy if exists "anon lit les actualités publiées" on public.news;
create policy "anon lit les actualités publiées"
  on public.news for select to anon
  using (status = 'published' and published_at <= now());

drop policy if exists "anon lit les types de partenariat publiés" on public.partnership_types;
create policy "anon lit les types de partenariat publiés"
  on public.partnership_types for select to anon
  using (status = 'published');

drop policy if exists "anon lit les axes de partenariat publiés" on public.partnership_axes;
create policy "anon lit les axes de partenariat publiés"
  on public.partnership_axes for select to anon
  using (status = 'published');

drop policy if exists "anon lit le profil du fondateur publié" on public.founder_profile;
create policy "anon lit le profil du fondateur publié"
  on public.founder_profile for select to anon
  using (status = 'published');

-- -----------------------------------------------------------------------------
-- 5. Traductions : visibles seulement si le contenu parent est visible
-- -----------------------------------------------------------------------------
drop policy if exists "anon lit les traductions de navigation publiées" on public.navigation_item_translations;
create policy "anon lit les traductions de navigation publiées"
  on public.navigation_item_translations for select to anon
  using (exists (select 1 from public.navigation_items p
                 where p.id = item_id and p.status = 'published' and p.visible = true));

drop policy if exists "anon lit les traductions de pages publiées" on public.page_translations;
create policy "anon lit les traductions de pages publiées"
  on public.page_translations for select to anon
  using (exists (select 1 from public.pages p
                 where p.id = page_id and p.status = 'published'));

drop policy if exists "anon lit les traductions de valeurs publiées" on public.value_translations;
create policy "anon lit les traductions de valeurs publiées"
  on public.value_translations for select to anon
  using (exists (select 1 from public.institution_values p
                 where p.id = value_id and p.status = 'published'));

drop policy if exists "anon lit les traductions de gouvernance publiées" on public.governance_translations;
create policy "anon lit les traductions de gouvernance publiées"
  on public.governance_translations for select to anon
  using (exists (select 1 from public.governance_bodies p
                 where p.id = body_id and p.status = 'published'));

drop policy if exists "anon lit les traductions de domaines publiés" on public.expertise_translations;
create policy "anon lit les traductions de domaines publiés"
  on public.expertise_translations for select to anon
  using (exists (select 1 from public.expertise_domains p
                 where p.id = domain_id and p.status = 'published'));

drop policy if exists "anon lit les traductions de services publiés" on public.service_translations;
create policy "anon lit les traductions de services publiés"
  on public.service_translations for select to anon
  using (exists (select 1 from public.services p
                 where p.id = service_id and p.status = 'published'));

drop policy if exists "anon lit les traductions de recherche publiées" on public.research_translations;
create policy "anon lit les traductions de recherche publiées"
  on public.research_translations for select to anon
  using (exists (select 1 from public.research_topics p
                 where p.id = topic_id and p.status = 'published'));

drop policy if exists "anon lit les traductions de publications publiées" on public.publication_translations;
create policy "anon lit les traductions de publications publiées"
  on public.publication_translations for select to anon
  using (exists (select 1 from public.publications p
                 where p.id = publication_id and p.status = 'published'
                   and p.published_at <= now()));

drop policy if exists "anon lit les traductions d'actualités publiées" on public.news_translations;
create policy "anon lit les traductions d'actualités publiées"
  on public.news_translations for select to anon
  using (exists (select 1 from public.news p
                 where p.id = news_id and p.status = 'published'
                   and p.published_at <= now()));

drop policy if exists "anon lit les traductions de types de partenariat publiés" on public.partnership_translations;
create policy "anon lit les traductions de types de partenariat publiés"
  on public.partnership_translations for select to anon
  using (exists (select 1 from public.partnership_types p
                 where p.id = type_id and p.status = 'published'));

drop policy if exists "anon lit les traductions d'axes de partenariat publiés" on public.partnership_axis_translations;
create policy "anon lit les traductions d'axes de partenariat publiés"
  on public.partnership_axis_translations for select to anon
  using (exists (select 1 from public.partnership_axes p
                 where p.id = axis_id and p.status = 'published'));

drop policy if exists "anon lit les traductions du fondateur publiées" on public.founder_translations;
create policy "anon lit les traductions du fondateur publiées"
  on public.founder_translations for select to anon
  using (exists (select 1 from public.founder_profile p
                 where p.id = founder_id and p.status = 'published'));
