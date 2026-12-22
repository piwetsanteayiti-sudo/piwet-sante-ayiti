-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0006 : publications et médias (M3)
-- Réf. : cahier V2.0 § 8, § 15.1 à 15.4, § 16 ; conception UML (Publication,
--        MediaAsset, activité A2, scénario S3) ; matrice-permissions.md
--        (Publications, Médias, conditions 4, 6 à 9) ; threat-model.md M04,
--        M07, M14, M15, M21 ; CLAUDE.md règles 5 et 6.
--
-- Tables : media_assets (Confidentiel : aucune lecture anonyme), publications
-- et publication_translations. Même modèle d'accès que 0001 à 0003 :
--   * l'API NestJS (service_role) ignore la RLS et filtre elle-même
--     status = 'published' et published_at <= now() sur les routes publiques ;
--   * anon ne lit que les publications publiées et leurs traductions ;
--   * authenticated n'a aucun accès direct ; aucune politique d'écriture.
--
-- Décisions de la sous-étape 0 du module M3 (21/12/2026) :
--   * catégorie = `type`, liste fermée de 5 valeurs (§ 8.2, TypePublication de
--     la conception), plutôt qu'une table de catégories ;
--   * aucune donnée initiale : les exemples de la maquette (§ 8.5) sont « à
--     authentifier » et ne sont jamais présentés comme réels ;
--   * fichiers déposés dans `private-editorial`, déplacés vers un bucket public
--     à la publication (PDF → public-publications, couverture →
--     public-site-media), ramenés dans le bucket privé à l'archivage ;
--   * recherche du catalogue par fonctions SQL à paramètres typés (règle 6),
--     insensible aux accents ; recherche plein texte complète en M6.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Médias (§ 15.1 : bucket, chemin, nom, type MIME, taille, alt, propriétaire)
--    Chemin généré par l'API (<dossier>/<uuid>.<ext>) : jamais le nom saisi
--    (traversée de chemin, M14). original_name n'est qu'une étiquette pour
--    l'administration, affichée échappée par React.
-- -----------------------------------------------------------------------------
create table public.media_assets (
  id            uuid primary key default gen_random_uuid(),
  bucket        text not null
                check (bucket in ('private-editorial', 'public-site-media', 'public-publications')),
  path          text not null
                check (path ~ '^[a-z0-9-]+/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png|pdf)$'),
  original_name text check (char_length(original_name) between 1 and 200),
  mime_type     text not null
                check (mime_type in ('image/webp', 'image/jpeg', 'image/png', 'application/pdf')),
  size_bytes    integer not null check (size_bytes > 0),
  alt_text      text check (char_length(alt_text) <= 250),
  owner_id      uuid not null references private.admin_profiles (id) on delete restrict,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint media_assets_unique_path unique (bucket, path),
  -- Tailles retenues le 20/12/2026 : images 5 Mo, PDF 20 Mo.
  constraint media_assets_taille_max check (
    (mime_type = 'application/pdf' and size_bytes <= 20971520)
    or (mime_type <> 'application/pdf' and size_bytes <= 5242880)),
  -- Bucket public cohérent avec le type : PDF ou images seulement.
  constraint media_assets_bucket_type check (
    (bucket <> 'public-publications' or mime_type = 'application/pdf')
    and (bucket <> 'public-site-media' or mime_type <> 'application/pdf')),
  -- Extension du chemin cohérente avec le type MIME.
  constraint media_assets_extension_type check (
    (mime_type = 'application/pdf' and path like '%.pdf')
    or (mime_type = 'image/webp' and path like '%.webp')
    or (mime_type = 'image/jpeg' and path like '%.jpg')
    or (mime_type = 'image/png'  and path like '%.png'))
);

create index media_assets_owner_idx on public.media_assets (owner_id);

-- Clés étrangères annoncées en 0002 et 0003 (« ajoutées avec le module Média »).
alter table public.expertise_domains
  add constraint expertise_domains_image_fk
  foreign key (image_id) references public.media_assets (id) on delete restrict;
alter table public.founder_profile
  add constraint founder_profile_portrait_fk
  foreign key (portrait_id) references public.media_assets (id) on delete restrict;

-- -----------------------------------------------------------------------------
-- 2. Publications (§ 8.4) et traductions
-- -----------------------------------------------------------------------------
create table public.publications (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  type             text not null
                   check (type in ('scientific-article', 'technical-report', 'study',
                                   'policy-brief', 'guide-tool')),
  publication_date date not null check (publication_date >= date '1900-01-01'),
  authors          text not null check (char_length(authors) between 1 and 300),
  keywords         text[] not null default '{}'
                   check (cardinality(keywords) <= 20
                          and array_position(keywords, null) is null
                          and char_length(array_to_string(keywords, ',')) <= 1000),
  doi              text check (doi ~ '^10\.[0-9]{4,9}/[^[:space:]]+$' and char_length(doi) <= 200),
  license          text check (char_length(license) between 1 and 120),
  cover_id         uuid references public.media_assets (id) on delete restrict,
  pdf_id           uuid references public.media_assets (id) on delete restrict,
  status           text not null default 'draft'
                   check (status in ('draft', 'review', 'published', 'archived')),
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint publications_publie_exige_date check (status <> 'published' or published_at is not null)
);

comment on column public.publications.type is
  'Catégorie (§ 8.2) : article scientifique, rapport technique, étude et recherche, note de politique, guide et outil.';

create index publications_catalogue_idx on public.publications (status, publication_date desc);
create index publications_type_idx      on public.publications (type);
create index publications_cover_idx     on public.publications (cover_id);
create index publications_pdf_idx       on public.publications (pdf_id);

-- description : texte riche assaini à l'enregistrement par l'API
-- (sanitize-html, règle 5) ; jamais affiché sans DOMPurify côté React.
create table public.publication_translations (
  id              uuid primary key default gen_random_uuid(),
  publication_id  uuid not null references public.publications (id) on delete cascade,
  locale          text not null check (locale in ('ht', 'fr', 'es', 'en')),
  title           text not null check (char_length(title) between 1 and 250),
  summary         text check (char_length(summary) <= 600),
  description     text check (char_length(description) <= 20000),
  seo_title       text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 160),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint publication_translations_unique_locale unique (publication_id, locale)
);

-- -----------------------------------------------------------------------------
-- 3. Garde-fou en base (seconde barrière derrière l'API, menaces M15 et M21) :
--    une publication ne passe à 'published' qu'avec un titre français, un PDF
--    déjà déplacé dans public-publications et, si elle en a une, une
--    couverture dans public-site-media.
-- -----------------------------------------------------------------------------
create or replace function private.check_publication_publishable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'published' then
    return new;
  end if;
  if new.pdf_id is null or not exists (
       select 1 from public.media_assets m
       where m.id = new.pdf_id
         and m.bucket = 'public-publications'
         and m.mime_type = 'application/pdf') then
    raise exception 'publication % : PDF absent du bucket public-publications', new.id
      using errcode = '23514';
  end if;
  if new.cover_id is not null and not exists (
       select 1 from public.media_assets m
       where m.id = new.cover_id
         and m.bucket = 'public-site-media') then
    raise exception 'publication % : couverture absente du bucket public-site-media', new.id
      using errcode = '23514';
  end if;
  if not exists (
       select 1 from public.publication_translations t
       where t.publication_id = new.id and t.locale = 'fr') then
    raise exception 'publication % : traduction française requise', new.id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.check_publication_publishable() from public;

create trigger publications_publishable
  before insert or update of status, pdf_id, cover_id on public.publications
  for each row execute function private.check_publication_publishable();

-- -----------------------------------------------------------------------------
-- 4. Déclencheurs updated_at (fonction créée en 0001)
-- -----------------------------------------------------------------------------
create trigger media_assets_updated_at             before update on public.media_assets
  for each row execute function private.set_updated_at();
create trigger publications_updated_at             before update on public.publications
  for each row execute function private.set_updated_at();
create trigger publication_translations_updated_at before update on public.publication_translations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. RLS — activation
-- -----------------------------------------------------------------------------
alter table public.media_assets             enable row level security;
alter table public.publications             enable row level security;
alter table public.publication_translations enable row level security;

-- -----------------------------------------------------------------------------
-- 6. Droits SQL
--    media_assets : aucune lecture anonyme ni authentifiée (matrice, note 6 :
--    le public télécharge par URL publique, jamais par les métadonnées).
-- -----------------------------------------------------------------------------
revoke all on public.media_assets, public.publications, public.publication_translations
  from anon, authenticated;

grant select on public.publications, public.publication_translations to anon;

grant select, insert, update, delete
  on public.media_assets, public.publications, public.publication_translations
  to service_role;

-- -----------------------------------------------------------------------------
-- 7. Politiques : lecture anonyme des seules publications publiées dont la
--    date de publication est atteinte (règle 2). Aucune sur media_assets.
-- -----------------------------------------------------------------------------
create policy "anon lit les publications publiées"
  on public.publications for select to anon
  using (status = 'published' and published_at <= now());

create policy "anon lit les traductions de publications publiées"
  on public.publication_translations for select to anon
  using (exists (select 1 from public.publications p
                 where p.id = publication_id
                   and p.status = 'published'
                   and p.published_at <= now()));

-- -----------------------------------------------------------------------------
-- 8. Catalogue public : fonctions à paramètres typés (règle 6), réservées à
--    l'API (service_role). Elles ne voient que les publications publiées.
--    La recherche porte sur les titres (toutes langues), les auteurs et les
--    mots-clés, sans tenir compte des accents ni de la casse ; les jokers
--    LIKE saisis (% _ \) sont échappés : ils sont cherchés tels quels.
-- -----------------------------------------------------------------------------
create or replace function public.search_publications(
  p_q      text,
  p_type   text,
  p_year   integer,
  p_limit  integer,
  p_offset integer
)
returns table (id uuid, total_count bigint)
language sql
stable
set search_path = ''
as $$
  -- Motif : saisie sans accents puis en minuscules (indépendant de la locale),
  -- jokers LIKE échappés.
  with q as (
    select nullif(btrim(coalesce(p_q, '')), '') as saisie,
           replace(replace(replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, btrim(coalesce(p_q, '')))),
             '\', '\\'), '%', '\%'), '_', '\_') as motif
  ),
  filtre as (
    select p.id, p.publication_date
    from public.publications p
    cross join q
    where p.status = 'published'
      and p.published_at <= now()
      and (p_type is null or p.type = p_type)
      and (p_year is null or extract(year from p.publication_date)::integer = p_year)
      and (
        q.saisie is null
        or lower(extensions.unaccent('extensions.unaccent'::regdictionary, p.authors)) like '%' || q.motif || '%' escape '\'
        or lower(extensions.unaccent('extensions.unaccent'::regdictionary, array_to_string(p.keywords, ' '))) like '%' || q.motif || '%' escape '\'
        or exists (select 1 from public.publication_translations t
                   where t.publication_id = p.id
                     and lower(extensions.unaccent('extensions.unaccent'::regdictionary, t.title)) like '%' || q.motif || '%' escape '\')
      )
  )
  select f.id, count(*) over () as total_count
  from filtre f
  order by f.publication_date desc, f.id
  limit least(greatest(coalesce(p_limit, 6), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- Compteurs des filtres (§ 8.2, § 8.3) : calculés à partir des publications
-- réellement publiées, jamais les chiffres de la maquette.
create or replace function public.publication_facets()
returns table (facet text, value text, total bigint)
language sql
stable
set search_path = ''
as $$
  select 'type', p.type, count(*)
  from public.publications p
  where p.status = 'published' and p.published_at <= now()
  group by p.type
  union all
  select 'year', extract(year from p.publication_date)::integer::text, count(*)
  from public.publications p
  where p.status = 'published' and p.published_at <= now()
  group by extract(year from p.publication_date)::integer;
$$;

revoke all on function public.search_publications(text, text, integer, integer, integer)
  from public, anon, authenticated;
revoke all on function public.publication_facets() from public, anon, authenticated;
grant execute on function public.search_publications(text, text, integer, integer, integer) to service_role;
grant execute on function public.publication_facets() to service_role;

-- -----------------------------------------------------------------------------
-- 9. Buckets Storage (§ 15.4), repris de policies/storage/01_buckets.sql.
--    Aucune politique sur storage.objects (02_policies_objets.sql) : écriture
--    et déplacement par l'API (service_role) seulement ; pas de listing ;
--    private-editorial lu uniquement par URL signée de courte durée.
--    SVG exclus (M07, M14). Tailles : images 5 Mo, PDF 20 Mo.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('public-site-media', 'public-site-media', true,
   5242880, array['image/webp', 'image/jpeg', 'image/png']),
  ('public-publications', 'public-publications', true,
   20971520, array['application/pdf']),
  ('private-editorial', 'private-editorial', false,
   20971520, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
