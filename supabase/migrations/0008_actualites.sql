-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0008 : actualités (M4)
-- Réf. : cahier V2.0 § 10.1, § 15.1, § 16 ; conception UML (Actualite,
--        ActualiteTraduction) ; matrice-permissions.md (Actualités, note 4) ;
--        threat-model.md M04, M07, M15, M21 ; CLAUDE.md règles 2, 5 et 6.
--
-- Tables : news et news_translations. Même modèle d'accès que 0006 :
--   * l'API NestJS (service_role) ignore la RLS et filtre elle-même
--     status = 'published' et published_at <= now() sur les routes publiques ;
--   * anon ne lit que les actualités publiées dont la date est atteinte, et
--     leurs traductions ;
--   * authenticated n'a aucun accès direct ; aucune politique d'écriture.
--
-- Décisions de la sous-étape 0 du module M4 (21/12/2026) :
--   * date affichée = published_at : elle sert au tri et à l'affichage ; une
--     date future vaut programmation (actualité cachée jusqu'à cette date).
--     Pas de colonne date_actualite séparée (la classe Actualite de la
--     conception est couverte par published_at) ;
--   * publication réservée à l'Administrateur (API) ; un titre français est
--     exigé ici aussi, en seconde barrière ;
--   * couverture facultative, gérée par le module médias de M3 : déposée dans
--     private-editorial, déplacée vers public-site-media à la publication ;
--     aucun nouveau bucket ;
--   * corps en texte riche assaini à l'enregistrement par l'API
--     (sanitize-html, règle 5), affiché seulement par RichText (DOMPurify) ;
--   * aucune donnée initiale : les actualités réelles sont à fournir par
--     l'institution (§ 22), aucune actualité fictive n'est publiée.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Actualités (§ 10.1 : titre, slug, date, image facultative, résumé, corps,
--    langue, statut) — les textes sont dans news_translations.
-- -----------------------------------------------------------------------------
create table public.news (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  cover_id     uuid references public.media_assets (id) on delete restrict,
  status       text not null default 'draft'
               check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint news_publiee_exige_date check (status <> 'published' or published_at is not null)
);

comment on column public.news.published_at is
  'Date affichée et date de tri ; une date future programme la parution (cachée avant).';

create index news_liste_idx  on public.news (status, published_at desc);
create index news_cover_idx  on public.news (cover_id);

-- body : texte riche assaini à l'enregistrement par l'API (sanitize-html,
-- règle 5) ; jamais affiché sans DOMPurify côté React.
create table public.news_translations (
  id              uuid primary key default gen_random_uuid(),
  news_id         uuid not null references public.news (id) on delete cascade,
  locale          text not null check (locale in ('ht', 'fr', 'es', 'en')),
  title           text not null check (char_length(btrim(title)) between 1 and 250),
  summary         text check (char_length(summary) <= 400),
  body            text check (char_length(body) <= 20000),
  seo_title       text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 160),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint news_translations_unique_locale unique (news_id, locale)
);

-- -----------------------------------------------------------------------------
-- 2. Garde-fou en base (seconde barrière derrière l'API, menaces M15 et M21) :
--    une actualité ne passe à 'published' qu'avec un titre français et, si
--    elle en a une, une couverture déjà déplacée dans public-site-media.
-- -----------------------------------------------------------------------------
create or replace function private.check_news_publishable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'published' then
    return new;
  end if;
  if new.cover_id is not null and not exists (
       select 1 from public.media_assets m
       where m.id = new.cover_id
         and m.bucket = 'public-site-media') then
    raise exception 'actualité % : couverture absente du bucket public-site-media', new.id
      using errcode = '23514';
  end if;
  if not exists (
       select 1 from public.news_translations t
       where t.news_id = new.id and t.locale = 'fr') then
    raise exception 'actualité % : traduction française requise', new.id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.check_news_publishable() from public;

create trigger news_publishable
  before insert or update of status, cover_id on public.news
  for each row execute function private.check_news_publishable();

-- -----------------------------------------------------------------------------
-- 3. Déclencheurs updated_at (fonction créée en 0001)
-- -----------------------------------------------------------------------------
create trigger news_updated_at              before update on public.news
  for each row execute function private.set_updated_at();
create trigger news_translations_updated_at before update on public.news_translations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. RLS — activation
-- -----------------------------------------------------------------------------
alter table public.news              enable row level security;
alter table public.news_translations enable row level security;

-- -----------------------------------------------------------------------------
-- 5. Droits SQL : anon en lecture seule (filtrée par la RLS), authenticated
--    sans accès direct, écriture par l'API (service_role) seulement.
-- -----------------------------------------------------------------------------
revoke all on public.news, public.news_translations from anon, authenticated;

grant select on public.news, public.news_translations to anon;

grant select, insert, update, delete on public.news, public.news_translations to service_role;

-- -----------------------------------------------------------------------------
-- 6. Politiques : lecture anonyme des seules actualités publiées dont la date
--    de publication est atteinte (règle 2). Aucune politique d'écriture.
-- -----------------------------------------------------------------------------
create policy "anon lit les actualités publiées"
  on public.news for select to anon
  using (status = 'published' and published_at <= now());

create policy "anon lit les traductions d'actualités publiées"
  on public.news_translations for select to anon
  using (exists (select 1 from public.news n
                 where n.id = news_id
                   and n.status = 'published'
                   and n.published_at <= now()));
