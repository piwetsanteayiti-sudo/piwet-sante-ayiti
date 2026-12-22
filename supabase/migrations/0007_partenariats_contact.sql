-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0007 : partenariats et messages de contact (M5)
-- Réf. : cahier V2.0 § 9.1 à 9.4, § 15.1, § 16, § 17.2 à 17.4 ;
--        matrice-permissions.md (notes 1, 10 à 13) ;
--        politique-securite.md § 5.1 (conservation 24 mois) et § 10 ;
--        threat-model.md M02, M10, M17, M22 ;
--        CLAUDE.md, règle 6 (RLS et politiques dans la même migration).
--
-- Tables :
--   * partnership_types, partnership_axes et leurs traductions (contenus
--     publics) : même modèle d'accès que 0003. anon ne lit que les contenus
--     publiés ; authenticated n'a aucun accès direct ; aucune politique
--     d'écriture ; l'API (service_role) filtre elle-même status = 'published'.
--   * private.contact_messages (Confidentiel) : schéma private, REVOKE ALL,
--     RLS activée et AUCUNE politique. Seule l'API y accède :
--     POST /contact (insertion) et /admin/contact-messages (Administrateur).
--
-- Décisions de la sous-étape 0 du module M5 (21/12/2026) :
--   * icon : clé d'une liste fermée d'icônes dessinées dans le frontend
--     (aucun fichier, aucune URL, aucun SVG saisi : règle 5) ;
--   * subject : liste fermée (maquette « Objet »), pas de texte libre ;
--   * aucune adresse IP ni empreinte de navigateur enregistrée (minimisation) ;
--     la limite de débit de POST /contact est tenue par l'API ;
--   * aucun champ médical (§ 17.4, M22) ;
--   * conservation 24 mois : private.purge_contact_messages(), exécutable par
--     service_role seulement ; planification au déploiement.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Types de partenaires (§ 9.1) : 6, ordre administrable
-- -----------------------------------------------------------------------------
create table public.partnership_types (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  icon         text not null
               check (icon in ('public-institutions', 'international-organizations', 'universities',
                               'hospitals', 'community-organizations', 'private-sector')),
  sort_order   integer not null default 0,
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint partnership_types_publie_exige_date check (status <> 'published' or published_at is not null)
);

create index partnership_types_status_idx on public.partnership_types (status, sort_order);

create table public.partnership_translations (
  id          uuid primary key default gen_random_uuid(),
  type_id     uuid not null references public.partnership_types (id) on delete cascade,
  locale      text not null check (locale in ('ht', 'fr', 'es', 'en')),
  name        text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 400),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint partnership_translations_unique_locale unique (type_id, locale)
);

-- -----------------------------------------------------------------------------
-- 2. Axes de collaboration (§ 9.2) : 4, ordre administrable
-- -----------------------------------------------------------------------------
create table public.partnership_axes (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  icon         text not null
               check (icon in ('research', 'technical-assistance', 'capacity-building',
                               'program-implementation')),
  sort_order   integer not null default 0,
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint partnership_axes_publie_exige_date check (status <> 'published' or published_at is not null)
);

create index partnership_axes_status_idx on public.partnership_axes (status, sort_order);

create table public.partnership_axis_translations (
  id          uuid primary key default gen_random_uuid(),
  axis_id     uuid not null references public.partnership_axes (id) on delete cascade,
  locale      text not null check (locale in ('ht', 'fr', 'es', 'en')),
  title       text not null check (char_length(title) between 1 and 160),
  description text check (char_length(description) <= 400),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint partnership_axis_translations_unique_locale unique (axis_id, locale)
);

-- -----------------------------------------------------------------------------
-- 3. Messages de contact (§ 9.3, Confidentiel, schéma private)
--    reference : identifiant court communiqué au visiteur dans la
--    confirmation (§ 9.3) ; ne donne accès à rien (le visiteur ne relit
--    jamais son message, matrice note 11).
--    Les bornes reprennent le DTO de l'API (seconde barrière).
-- -----------------------------------------------------------------------------
create table private.contact_messages (
  id             uuid primary key default gen_random_uuid(),
  reference      text not null unique
                 default ('C-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)))
                 check (reference ~ '^C-[0-9A-F]{8}$'),
  full_name      text not null check (char_length(btrim(full_name)) between 2 and 150),
  email          text not null
                 check (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  organization   text not null check (char_length(btrim(organization)) between 2 and 200),
  subject        text not null default 'general'
                 check (subject in ('general', 'partnership', 'technical-assistance', 'other')),
  message        text not null check (char_length(btrim(message)) between 20 and 3000),
  locale         text not null check (locale in ('ht', 'fr', 'es', 'en')),
  status         text not null default 'new'
                 check (status in ('new', 'in_progress', 'handled', 'archived')),
  handled_by     uuid references private.admin_profiles (id) on delete restrict,
  handled_at     timestamptz,
  internal_notes text check (char_length(internal_notes) <= 2000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint contact_messages_traite_exige_date check (status <> 'handled' or handled_at is not null)
);

comment on table private.contact_messages is
  'Confidentiel. Aucune donnée de santé (§ 17.4). Conservation 24 mois (politique-securite.md § 5.1).';

create index contact_messages_status_idx     on private.contact_messages (status, created_at desc);
create index contact_messages_created_at_idx on private.contact_messages (created_at);

-- -----------------------------------------------------------------------------
-- 4. Déclencheurs updated_at (fonction créée en 0001)
-- -----------------------------------------------------------------------------
create trigger partnership_types_updated_at             before update on public.partnership_types
  for each row execute function private.set_updated_at();
create trigger partnership_translations_updated_at      before update on public.partnership_translations
  for each row execute function private.set_updated_at();
create trigger partnership_axes_updated_at              before update on public.partnership_axes
  for each row execute function private.set_updated_at();
create trigger partnership_axis_translations_updated_at before update on public.partnership_axis_translations
  for each row execute function private.set_updated_at();
create trigger contact_messages_updated_at              before update on private.contact_messages
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. RLS — activation
-- -----------------------------------------------------------------------------
alter table public.partnership_types             enable row level security;
alter table public.partnership_translations      enable row level security;
alter table public.partnership_axes              enable row level security;
alter table public.partnership_axis_translations enable row level security;
alter table private.contact_messages             enable row level security;

-- -----------------------------------------------------------------------------
-- 6. Droits SQL
--    Contenus publics : anon en lecture (filtrée par la RLS), authenticated
--    sans accès direct, service_role pour l'API.
--    Messages : aucun droit pour public, anon ni authenticated.
-- -----------------------------------------------------------------------------
revoke all on public.partnership_types, public.partnership_translations,
              public.partnership_axes, public.partnership_axis_translations
  from anon, authenticated;

grant select on public.partnership_types, public.partnership_translations,
                public.partnership_axes, public.partnership_axis_translations
  to anon;

grant select, insert, update, delete on public.partnership_types, public.partnership_translations,
                                        public.partnership_axes, public.partnership_axis_translations
  to service_role;

revoke all on private.contact_messages from public, anon, authenticated;
grant select, insert, update, delete on private.contact_messages to service_role;

-- -----------------------------------------------------------------------------
-- 7. Politiques : lecture anonyme des seuls contenus publiés.
--    private.contact_messages : AUCUNE politique (verrou 3, M02).
-- -----------------------------------------------------------------------------
create policy "anon lit les types de partenariat publiés"
  on public.partnership_types for select to anon
  using (status = 'published');

create policy "anon lit les traductions de types de partenariat publiés"
  on public.partnership_translations for select to anon
  using (exists (select 1 from public.partnership_types p
                 where p.id = type_id and p.status = 'published'));

create policy "anon lit les axes de partenariat publiés"
  on public.partnership_axes for select to anon
  using (status = 'published');

create policy "anon lit les traductions d'axes de partenariat publiés"
  on public.partnership_axis_translations for select to anon
  using (exists (select 1 from public.partnership_axes a
                 where a.id = axis_id and a.status = 'published'));

-- -----------------------------------------------------------------------------
-- 8. Conservation (politique-securite.md § 5.1) : suppression des messages
--    de plus de p_months mois (24 par défaut). Exécutable par service_role
--    seulement ; l'appelant journalise l'opération (audit_logs).
-- -----------------------------------------------------------------------------
create or replace function private.purge_contact_messages(p_months integer default 24)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  deleted integer;
begin
  if p_months is null or p_months < 1 or p_months > 120 then
    raise exception 'durée de conservation invalide' using errcode = '22023';
  end if;
  delete from private.contact_messages
  where created_at < now() - make_interval(months => p_months);
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

revoke all on function private.purge_contact_messages(integer) from public, anon, authenticated;
grant execute on function private.purge_contact_messages(integer) to service_role;

-- -----------------------------------------------------------------------------
-- 9. Données initiales (§ 9.1, § 9.2), publiées.
--    FR : textes du cahier. HT, ES, EN : PROPOSITIONS de l'équipe, à relire
--    par des locuteurs natifs (décision du 21/12/2026, comme 0004 ;
--    docs/04-design-ux-ui/traductions-a-fournir.md). Les axes n'ont pas de
--    description dans le cahier : à fournir.
-- -----------------------------------------------------------------------------
insert into public.partnership_types (slug, icon, sort_order, status, published_at) values
  ('institutions-publiques',              'public-institutions',         10, 'published', now()),
  ('organisations-internationales',       'international-organizations', 20, 'published', now()),
  ('universites-et-centres-de-recherche', 'universities',                30, 'published', now()),
  ('hopitaux-et-centres-de-sante',        'hospitals',                   40, 'published', now()),
  ('ong-et-organisations-communautaires', 'community-organizations',     50, 'published', now()),
  ('secteur-prive',                       'private-sector',              60, 'published', now())
on conflict (slug) do nothing;

insert into public.partnership_translations (type_id, locale, name, description)
select p.id, v.locale, v.name, v.description
from (values
  ('institutions-publiques', 'fr', 'Institutions publiques',
   'Administrations et organismes publics concernés par les politiques et services de santé.'),
  ('institutions-publiques', 'ht', 'Enstitisyon piblik',
   'Administrasyon ak òganis piblik ki konsène ak politik ak sèvis sante yo.'),
  ('institutions-publiques', 'es', 'Instituciones públicas',
   'Administraciones y organismos públicos involucrados en las políticas y los servicios de salud.'),
  ('institutions-publiques', 'en', 'Public institutions',
   'Government administrations and public bodies involved in health policies and services.'),

  ('organisations-internationales', 'fr', 'Organisations internationales',
   'Organisations engagées dans la coopération et le développement sanitaire.'),
  ('organisations-internationales', 'ht', 'Òganizasyon entènasyonal',
   'Òganizasyon ki angaje nan koperasyon ak devlopman sante.'),
  ('organisations-internationales', 'es', 'Organizaciones internacionales',
   'Organizaciones comprometidas con la cooperación y el desarrollo sanitario.'),
  ('organisations-internationales', 'en', 'International organizations',
   'Organizations committed to health cooperation and development.'),

  ('universites-et-centres-de-recherche', 'fr', 'Universités et centres de recherche',
   'Institutions académiques et scientifiques.'),
  ('universites-et-centres-de-recherche', 'ht', 'Inivèsite ak sant rechèch',
   'Enstitisyon akademik ak syantifik.'),
  ('universites-et-centres-de-recherche', 'es', 'Universidades y centros de investigación',
   'Instituciones académicas y científicas.'),
  ('universites-et-centres-de-recherche', 'en', 'Universities and research centers',
   'Academic and scientific institutions.'),

  ('hopitaux-et-centres-de-sante', 'fr', 'Hôpitaux et centres de santé',
   'Établissements et structures de soins.'),
  ('hopitaux-et-centres-de-sante', 'ht', 'Lopital ak sant sante',
   'Etablisman ak estrikti swen.'),
  ('hopitaux-et-centres-de-sante', 'es', 'Hospitales y centros de salud',
   'Establecimientos y estructuras de atención.'),
  ('hopitaux-et-centres-de-sante', 'en', 'Hospitals and health centers',
   'Healthcare facilities and care providers.'),

  ('ong-et-organisations-communautaires', 'fr', 'ONG et organisations communautaires',
   'Organisations intervenant auprès des communautés et des populations.'),
  ('ong-et-organisations-communautaires', 'ht', 'ONG ak òganizasyon kominotè',
   'Òganizasyon k ap travay ak kominote yo ak popilasyon an.'),
  ('ong-et-organisations-communautaires', 'es', 'ONG y organizaciones comunitarias',
   'Organizaciones que trabajan con las comunidades y las poblaciones.'),
  ('ong-et-organisations-communautaires', 'en', 'NGOs and community organizations',
   'Organizations working with communities and populations.'),

  ('secteur-prive', 'fr', 'Secteur privé',
   'Entreprises et acteurs privés intéressés par les enjeux de santé.'),
  ('secteur-prive', 'ht', 'Sektè prive',
   'Antrepriz ak aktè prive ki enterese nan kesyon sante yo.'),
  ('secteur-prive', 'es', 'Sector privado',
   'Empresas y actores privados interesados en los desafíos de la salud.'),
  ('secteur-prive', 'en', 'Private sector',
   'Companies and private actors with an interest in health issues.')
) as v (slug, locale, name, description)
join public.partnership_types p on p.slug = v.slug
on conflict (type_id, locale) do nothing;

insert into public.partnership_axes (slug, icon, sort_order, status, published_at) values
  ('projets-de-recherche-et-analyse',       'research',               10, 'published', now()),
  ('assistance-technique-et-conseil',       'technical-assistance',   20, 'published', now()),
  ('renforcement-des-capacites',            'capacity-building',      30, 'published', now()),
  ('mise-en-oeuvre-de-programmes-de-sante', 'program-implementation', 40, 'published', now())
on conflict (slug) do nothing;

insert into public.partnership_axis_translations (axis_id, locale, title)
select a.id, v.locale, v.title
from (values
  ('projets-de-recherche-et-analyse', 'fr', 'Projets de recherche et d''analyse'),
  ('projets-de-recherche-et-analyse', 'ht', 'Pwojè rechèch ak analiz'),
  ('projets-de-recherche-et-analyse', 'es', 'Proyectos de investigación y análisis'),
  ('projets-de-recherche-et-analyse', 'en', 'Research and analysis projects'),

  ('assistance-technique-et-conseil', 'fr', 'Assistance technique et conseil'),
  ('assistance-technique-et-conseil', 'ht', 'Asistans teknik ak konsèy'),
  ('assistance-technique-et-conseil', 'es', 'Asistencia técnica y asesoría'),
  ('assistance-technique-et-conseil', 'en', 'Technical assistance and advisory services'),

  ('renforcement-des-capacites', 'fr', 'Renforcement des capacités'),
  ('renforcement-des-capacites', 'ht', 'Ranfòsman kapasite'),
  ('renforcement-des-capacites', 'es', 'Fortalecimiento de capacidades'),
  ('renforcement-des-capacites', 'en', 'Capacity building'),

  ('mise-en-oeuvre-de-programmes-de-sante', 'fr', 'Mise en œuvre de programmes de santé'),
  ('mise-en-oeuvre-de-programmes-de-sante', 'ht', 'Aplikasyon pwogram sante'),
  ('mise-en-oeuvre-de-programmes-de-sante', 'es', 'Implementación de programas de salud'),
  ('mise-en-oeuvre-de-programmes-de-sante', 'en', 'Health program implementation')
) as v (slug, locale, title)
join public.partnership_axes a on a.slug = v.slug
on conflict (axis_id, locale) do nothing;
