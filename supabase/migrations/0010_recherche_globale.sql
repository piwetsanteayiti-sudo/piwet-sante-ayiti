-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0010 : recherche globale (M6)
-- Réf. : cahier V2.0 § 10.2, § 15.2 (index et recherche plein texte), § 16.1
--        (GET /search) ; threat-model.md M06, M10, M23 ; CLAUDE.md règles 2
--        et 6.
--
-- Aucune table créée : la migration ajoute un champ d'index (search_vector)
-- aux 5 tables de traductions cherchées, leurs index GIN, et la fonction
-- search_site réservée à l'API (service_role). Les politiques RLS existantes
-- ne changent pas.
--
-- Décisions de la sous-étape 0 du module M6 (21/12/2026) :
--   * contenus cherchés (§ 10.2) : pages institutionnelles ayant une route
--     publique (accueil, À propos et ses sections), domaines d'expertise,
--     services, publications, actualités ; le profil du fondateur n'est pas
--     cherché ;
--   * langue : la traduction de la langue active ; à défaut, la française
--     (même repli qu'à l'affichage) ;
--   * dictionnaires : racines françaises, espagnoles et anglaises ; créole en
--     dictionnaire neutre (PostgreSQL n'a pas de dictionnaire créole) ; accents
--     et casse ignorés dans toutes les langues ;
--   * la vue search_index prévue au plan est remplacée par la fonction
--     search_site : une vue du schéma public serait lisible par anon au
--     moindre oubli de revoke ;
--   * extrait en texte brut (résumé, sinon début du corps sans balises) ;
--     aucun extrait HTML produit par la base (pas de ts_headline) ;
--   * saisie lue par websearch_to_tsquery, qui n'échoue jamais sur une syntaxe
--     invalide ; une saisie sans terme positif (exclusion seule) ne renvoie
--     rien ; aucune concaténation SQL, aucun EXECUTE dynamique (M06).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Fonctions de normalisation (IMMUTABLE, utilisables dans un champ calculé)
--    unaccent seule n'est que STABLE ; la forme à dictionnaire explicite et
--    entièrement qualifiée ne dépend ni du search_path ni de la session.
-- -----------------------------------------------------------------------------
create or replace function private.search_text(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_text, '')));
$$;

comment on function private.search_text(text) is
  'Texte sans accents et en minuscules, pour l''index et la saisie de la recherche globale (M6).';

create or replace function private.search_config(p_locale text)
returns regconfig
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_locale
           when 'fr' then 'pg_catalog.french'::regconfig
           when 'es' then 'pg_catalog.spanish'::regconfig
           when 'en' then 'pg_catalog.english'::regconfig
           else 'pg_catalog.simple'::regconfig  -- créole : sans racines
         end;
$$;

comment on function private.search_config(text) is
  'Dictionnaire de recherche par langue : racines fr/es/en, neutre pour le créole (M6).';

revoke all on function private.search_text(text) from public, anon, authenticated;
revoke all on function private.search_config(text) from public, anon, authenticated;
-- service_role calcule le champ à chaque écriture de traduction et exécute la
-- recherche.
grant execute on function private.search_text(text) to service_role;
grant execute on function private.search_config(text) to service_role;

-- -----------------------------------------------------------------------------
-- 2. Champ d'index par traduction : titre (poids A), résumé (B), corps (C).
--    Les balises HTML du corps sont des jetons « tag » que les dictionnaires
--    n'indexent pas. Champ calculé et stocké : jamais saisi par l'API.
-- -----------------------------------------------------------------------------
alter table public.page_translations
  add column search_vector tsvector generated always as (
    setweight(to_tsvector(private.search_config(locale), private.search_text(title)), 'A')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(summary)), 'B')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(body)), 'C')
  ) stored;

alter table public.expertise_translations
  add column search_vector tsvector generated always as (
    setweight(to_tsvector(private.search_config(locale), private.search_text(name)), 'A')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(short_description)), 'B')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(description)), 'C')
  ) stored;

alter table public.service_translations
  add column search_vector tsvector generated always as (
    setweight(to_tsvector(private.search_config(locale), private.search_text(title)), 'A')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(short_description)), 'B')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(description)), 'C')
  ) stored;

alter table public.publication_translations
  add column search_vector tsvector generated always as (
    setweight(to_tsvector(private.search_config(locale), private.search_text(title)), 'A')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(summary)), 'B')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(description)), 'C')
  ) stored;

alter table public.news_translations
  add column search_vector tsvector generated always as (
    setweight(to_tsvector(private.search_config(locale), private.search_text(title)), 'A')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(summary)), 'B')
    || setweight(to_tsvector(private.search_config(locale), private.search_text(body)), 'C')
  ) stored;

create index page_translations_search_idx        on public.page_translations        using gin (search_vector);
create index expertise_translations_search_idx   on public.expertise_translations   using gin (search_vector);
create index service_translations_search_idx     on public.service_translations     using gin (search_vector);
create index publication_translations_search_idx on public.publication_translations using gin (search_vector);
create index news_translations_search_idx        on public.news_translations        using gin (search_vector);

-- -----------------------------------------------------------------------------
-- 3. Recherche globale (GET /search) : fonction à paramètres typés, réservée
--    à l'API. Elle ne voit que les contenus publiés dont la date est atteinte
--    (règle 2, appliquée aussi à pages, domaines et services) et ne renvoie
--    aucun identifiant interne ni statut.
--
--    Réponse (jsonb, toujours une ligne) :
--      { "total": n,                         -- résultats du type demandé
--        "counts": { "<type>": n, ... },     -- par type, sans filtre de type
--        "results": [ { "type", "slug", "pageType", "locale", "title",
--                       "excerpt" }, ... ] }
--    Saisie de moins de 2 caractères (après normalisation) : réponse vide.
--    limit borné à 1..20, offset ≥ 0 ; saisie tronquée à 100 caractères.
-- -----------------------------------------------------------------------------
create or replace function public.search_site(
  p_q      text,
  p_locale text,
  p_type   text,
  p_limit  integer,
  p_offset integer
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with params as (
    select private.search_text(btrim(left(btrim(coalesce(p_q, '')), 100))) as saisie,
           case when p_locale in ('ht', 'fr', 'es', 'en') then p_locale else 'fr' end as loc
  ),
  requetes as (
    select p.loc,
           websearch_to_tsquery(private.search_config(p.loc), p.saisie)  as q_loc,
           websearch_to_tsquery(private.search_config('fr'), p.saisie)   as q_fr,
           websearch_to_tsquery('pg_catalog.simple'::regconfig, p.saisie) as q_simple
    from params p
    where char_length(p.saisie) >= 2
  ),
  -- Contenus publics, publiés et parus. date_ref sert au départage du tri.
  contenus as not materialized (
    select 'page'::text as content_type, c.id, c.slug, c.page_type, c.published_at as date_ref
    from public.pages c
    where c.status = 'published' and c.published_at <= now()
      and c.page_type in ('home', 'about', 'about_section')
    union all
    select 'expertise', c.id, c.slug, null, c.published_at
    from public.expertise_domains c
    where c.status = 'published' and c.published_at <= now()
    union all
    select 'service', c.id, c.slug, null, c.published_at
    from public.services c
    where c.status = 'published' and c.published_at <= now()
    union all
    select 'publication', c.id, c.slug, null, c.publication_date::timestamptz
    from public.publications c
    where c.status = 'published' and c.published_at <= now()
    union all
    select 'news', c.id, c.slug, null, c.published_at
    from public.news c
    where c.status = 'published' and c.published_at <= now()
  ),
  -- Traductions sous une forme commune (colonnes explicites).
  traductions as not materialized (
    select 'page'::text as content_type, t.page_id as content_id, t.locale, t.title,
           t.summary, t.body as corps, t.search_vector
    from public.page_translations t
    union all
    select 'expertise', t.domain_id, t.locale, t.name, t.short_description, t.description, t.search_vector
    from public.expertise_translations t
    union all
    select 'service', t.service_id, t.locale, t.title, t.short_description, t.description, t.search_vector
    from public.service_translations t
    union all
    select 'publication', t.publication_id, t.locale, t.title, t.summary, t.description, t.search_vector
    from public.publication_translations t
    union all
    select 'news', t.news_id, t.locale, t.title, t.summary, t.body, t.search_vector
    from public.news_translations t
  ),
  -- Traduction retenue : langue active, sinon française.
  choisies as (
    select c.content_type, c.id, c.slug, c.page_type, c.date_ref,
           t.locale, t.title, t.summary, t.corps, t.search_vector,
           case when t.locale = r.loc then r.q_loc else r.q_fr end as requete,
           r.q_simple
    from contenus c
    cross join requetes r
    join traductions t on t.content_type = c.content_type and t.content_id = c.id
    where t.locale = r.loc
       or (t.locale = 'fr'
           and not exists (select 1 from traductions o
                           where o.content_type = c.content_type
                             and o.content_id = c.id
                             and o.locale = r.loc))
  ),
  -- Correspondances : texte de la traduction ; pour une publication, aussi
  -- ses auteurs et mots-clés (dictionnaire neutre, sans accents).
  trouves as (
    select ch.content_type, ch.slug, ch.page_type, ch.date_ref, ch.locale, ch.title,
           -- Texte brut : balises retirées, blancs ramenés à une espace.
           left(btrim(regexp_replace(
                  coalesce(nullif(btrim(ch.summary), ''),
                           regexp_replace(coalesce(ch.corps, ''), '<[^>]*>', ' ', 'g')),
                  '\s+', ' ', 'g')), 400) as extrait,
           ts_rank_cd(ch.search_vector, ch.requete) as rang
    from choisies ch
    -- querytree = 'T' : requête sans terme positif (exclusion seule, « -mot ») ;
    -- elle renverrait tout le site, elle ne renvoie rien.
    where (querytree(ch.requete) <> 'T' and ch.search_vector @@ ch.requete)
       or (ch.content_type = 'publication'
           and querytree(ch.q_simple) <> 'T'
           and exists (select 1 from public.publications p
                       where p.id = ch.id
                         and to_tsvector('pg_catalog.simple'::regconfig,
                                         private.search_text(p.authors || ' ' || array_to_string(p.keywords, ' ')))
                             @@ ch.q_simple))
  ),
  filtres as (
    select f.*
    from trouves f
    where p_type is null or f.content_type = p_type
  ),
  page_resultats as (
    select f.*
    from filtres f
    order by f.rang desc, f.date_ref desc nulls last, f.content_type, f.slug
    limit least(greatest(coalesce(p_limit, 10), 1), 20)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from filtres),
    'counts', coalesce((select jsonb_object_agg(x.content_type, x.n)
                        from (select content_type, count(*) as n from trouves group by content_type) x),
                       '{}'::jsonb),
    'results', coalesce((select jsonb_agg(jsonb_build_object(
                                  'type', r.content_type,
                                  'slug', r.slug,
                                  'pageType', r.page_type,
                                  'locale', r.locale,
                                  'title', r.title,
                                  'excerpt', r.extrait)
                                order by r.rang desc, r.date_ref desc nulls last, r.content_type, r.slug)
                         from page_resultats r),
                        '[]'::jsonb)
  );
$$;

comment on function public.search_site(text, text, text, integer, integer) is
  'Recherche globale (GET /search, M6) dans les contenus publiés et parus ; réservée à l''API.';

revoke all on function public.search_site(text, text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.search_site(text, text, text, integer, integer) to service_role;
