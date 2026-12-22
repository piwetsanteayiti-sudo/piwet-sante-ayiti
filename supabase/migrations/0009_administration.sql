-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0009 : administration (M7)
-- Réf. : cahier V2.0 § 11, § 15.2, § 16.2, § 17.1, § 17.2 ;
--        matrice-permissions.md (Utilisateurs / rôles, notes 16 à 21) ;
--        threat-model.md M03, M04, M16, M17 ; CLAUDE.md règles 1 et 6.
--
-- Aucune nouvelle table. Modèle d'accès inchangé (décision de la sous-étape 0
-- du module M7, 21/12/2026) :
--   * AUCUNE politique RLS d'écriture pour authenticated : l'administration
--     passe uniquement par l'API NestJS (service_role), qui relit le rôle et
--     is_active en base à chaque requête (CLAUDE.md règle 6). La demande
--     « politiques d'écriture pour admin / editor / translator » est couverte
--     par les @Roles de l'API, pas par la RLS ;
--   * aucune suppression physique des contenus éditoriaux : service_role perd
--     le droit DELETE sur leurs tables (archiver : status = 'archived'). Les
--     médias non utilisés (fichiers) et les messages de contact (données
--     personnelles, matrice note 13) restent supprimables ;
--   * dernier Administrateur actif protégé en base, en plus de l'API ;
--   * fonctions réservées à service_role : liste des comptes (avec l'e-mail
--     de auth.users, jamais copié), compteurs du tableau de bord, traductions
--     manquantes, purge du journal d'audit après 12 mois.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Nom d'affichage des comptes d'administration (facultatif)
--    L'e-mail reste dans auth.users : il n'est pas recopié ici.
-- -----------------------------------------------------------------------------
alter table private.admin_profiles
  add column display_name text
  check (display_name is null or char_length(btrim(display_name)) between 1 and 120);

-- -----------------------------------------------------------------------------
-- 2. Dernier Administrateur actif (matrice note 17)
--    Rétrograder ou désactiver le dernier Administrateur actif est refusé
--    (errcode 23514). Le verrou consultatif sérialise deux changements
--    simultanés (deux Administrateurs qui se rétrogradent l'un l'autre).
-- -----------------------------------------------------------------------------
create or replace function private.keep_last_active_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.role = 'admin' and old.is_active
     and not (new.role = 'admin' and new.is_active) then
    perform pg_advisory_xact_lock(hashtext('private.admin_profiles.last_active_admin'));
    if not exists (select 1 from private.admin_profiles a
                   where a.role = 'admin' and a.is_active and a.id <> old.id) then
      raise exception 'au moins un administrateur actif est requis' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.keep_last_active_admin() from public;

create trigger admin_profiles_keep_last_active_admin
  before update of role, is_active on private.admin_profiles
  for each row execute function private.keep_last_active_admin();

-- -----------------------------------------------------------------------------
-- 3. Liste des comptes d'administration (GET /admin/users, Administrateur)
--    security definer : lit auth.users (e-mail, dernière connexion) et
--    auth.mfa_factors (MFA activé), que service_role ne lit pas directement.
--    Paramètres typés et bornés ; recherche par motif échappé (aucune
--    concaténation SQL, CLAUDE.md règle 6).
-- -----------------------------------------------------------------------------
create or replace function private.admin_users(
  p_id     uuid    default null,
  p_q      text    default null,
  p_limit  integer default 20,
  p_offset integer default 0
)
returns table (
  id              uuid,
  user_id         uuid,
  email           text,
  display_name    text,
  role            text,
  is_active       boolean,
  mfa_enabled     boolean,
  last_sign_in_at timestamptz,
  created_at      timestamptz,
  updated_at      timestamptz,
  total           bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  pattern text;
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'limite invalide' using errcode = '22023';
  end if;
  if p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise exception 'décalage invalide' using errcode = '22023';
  end if;
  if p_q is not null and char_length(p_q) > 100 then
    raise exception 'recherche trop longue' using errcode = '22023';
  end if;

  if p_q is not null and btrim(p_q) <> '' then
    pattern := '%' || replace(replace(replace(btrim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  select p.id, p.user_id, u.email::text, p.display_name, p.role, p.is_active,
         exists (select 1 from auth.mfa_factors f
                 where f.user_id = p.user_id and f.status::text = 'verified'),
         u.last_sign_in_at, p.created_at, p.updated_at,
         count(*) over ()
  from private.admin_profiles p
  join auth.users u on u.id = p.user_id
  where (p_id is null or p.id = p_id)
    and (pattern is null or u.email::text ilike pattern or p.display_name ilike pattern)
  order by p.created_at, p.id
  limit p_limit offset p_offset;
end;
$$;

revoke all on function private.admin_users(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function private.admin_users(uuid, text, integer, integer) to service_role;

-- -----------------------------------------------------------------------------
-- 4. Compteurs du tableau de bord (§ 11.1) : contenus par statut et messages
--    de contact par état. Aucun contenu, seulement des nombres.
-- -----------------------------------------------------------------------------
create or replace function private.admin_content_counts()
returns table (resource text, status text, total bigint)
language sql
stable
set search_path = ''
as $$
  select 'pages', status, count(*) from public.pages group by status
  union all select 'about_values', status, count(*) from public.institution_values group by status
  union all select 'about_governance', status, count(*) from public.governance_bodies group by status
  union all select 'navigation', status, count(*) from public.navigation_items group by status
  union all select 'expertise', status, count(*) from public.expertise_domains group by status
  union all select 'services', status, count(*) from public.services group by status
  union all select 'publications', status, count(*) from public.publications group by status
  union all select 'news', status, count(*) from public.news group by status
  union all select 'partnership_types', status, count(*) from public.partnership_types group by status
  union all select 'partnership_axes', status, count(*) from public.partnership_axes group by status
  union all select 'founder', status, count(*) from public.founder_profile group by status
  union all select 'contact_messages', status, count(*) from private.contact_messages group by status
$$;

revoke all on function private.admin_content_counts() from public, anon, authenticated;
grant execute on function private.admin_content_counts() to service_role;

-- -----------------------------------------------------------------------------
-- 5. Traductions manquantes (§ 11.1 « traductions incomplètes »)
--    Une langue manque quand le contenu n'a aucune traduction dans cette
--    langue. Les contenus archivés sont ignorés. ref = slug, code ou route.
-- -----------------------------------------------------------------------------
create or replace function private.translation_gaps(p_resource text default null)
returns table (resource text, id uuid, ref text, status text, missing text[])
language sql
stable
set search_path = ''
as $$
  with items (resource, id, ref, status, have) as (
    select 'pages', x.id, x.slug, x.status,
           array(select t.locale from public.page_translations t where t.page_id = x.id)
    from public.pages x
    union all
    select 'about_values', x.id, x.code, x.status,
           array(select t.locale from public.value_translations t where t.value_id = x.id)
    from public.institution_values x
    union all
    select 'about_governance', x.id, x.code, x.status,
           array(select t.locale from public.governance_translations t where t.body_id = x.id)
    from public.governance_bodies x
    union all
    select 'navigation', x.id, x.route, x.status,
           array(select t.locale from public.navigation_translations t where t.item_id = x.id)
    from public.navigation_items x
    union all
    select 'expertise', x.id, x.slug, x.status,
           array(select t.locale from public.expertise_translations t where t.domain_id = x.id)
    from public.expertise_domains x
    union all
    select 'services', x.id, x.slug, x.status,
           array(select t.locale from public.service_translations t where t.service_id = x.id)
    from public.services x
    union all
    select 'publications', x.id, x.slug, x.status,
           array(select t.locale from public.publication_translations t where t.publication_id = x.id)
    from public.publications x
    union all
    select 'news', x.id, x.slug, x.status,
           array(select t.locale from public.news_translations t where t.news_id = x.id)
    from public.news x
    union all
    select 'partnership_types', x.id, x.slug, x.status,
           array(select t.locale from public.partnership_translations t where t.type_id = x.id)
    from public.partnership_types x
    union all
    select 'partnership_axes', x.id, x.slug, x.status,
           array(select t.locale from public.partnership_axis_translations t where t.axis_id = x.id)
    from public.partnership_axes x
    union all
    select 'founder', x.id, null, x.status,
           array(select t.locale from public.founder_translations t where t.founder_id = x.id)
    from public.founder_profile x
  )
  select i.resource, i.id, i.ref, i.status,
         array(select l.locale
               from unnest(array['ht', 'fr', 'es', 'en']) with ordinality as l(locale, n)
               where not (l.locale = any (i.have))
               order by l.n)
  from items i
  where i.status <> 'archived'
    and (p_resource is null or i.resource = p_resource)
    and not (array['ht', 'fr', 'es', 'en'] <@ i.have)
  order by i.resource, i.ref nulls first, i.id
$$;

revoke all on function private.translation_gaps(text) from public, anon, authenticated;
grant execute on function private.translation_gaps(text) to service_role;

-- -----------------------------------------------------------------------------
-- 6. Purge du journal d'audit (matrice note 21 : 12 mois)
--    security definer : service_role n'a pas le droit DELETE sur audit_logs
--    (0001). Durée minimale 12 mois : une clé volée ne peut pas effacer
--    l'historique récent. La purge est elle-même journalisée.
--    Planification au déploiement (comme purge_contact_messages).
-- -----------------------------------------------------------------------------
create or replace function private.purge_audit_logs(p_months integer default 12)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  if p_months is null or p_months < 12 or p_months > 120 then
    raise exception 'durée de conservation invalide' using errcode = '22023';
  end if;
  delete from private.audit_logs
  where created_at < now() - make_interval(months => p_months);
  get diagnostics deleted = row_count;
  insert into private.audit_logs (action, resource, metadata)
  values ('audit.purge', 'audit_logs', jsonb_build_object('deleted', deleted, 'months', p_months));
  return deleted;
end;
$$;

revoke all on function private.purge_audit_logs(integer) from public, anon, authenticated;
grant execute on function private.purge_audit_logs(integer) to service_role;

-- Filtre du journal par action (GET /admin/audit-logs?action=…)
create index audit_logs_action_idx on private.audit_logs (action, created_at desc);

-- -----------------------------------------------------------------------------
-- 7. Aucune suppression physique des contenus éditoriaux (§ 15.2)
--    service_role (l'API) perd DELETE ; on archive. founder_profile n'avait
--    déjà que SELECT et UPDATE (0002). Restent supprimables par l'API :
--    media_assets (média jamais utilisé), contact_messages (données
--    personnelles), site_settings / social_links (paramètres, Administrateur).
-- -----------------------------------------------------------------------------
revoke delete on
  public.pages,              public.page_translations,
  public.institution_values, public.value_translations,
  public.governance_bodies,  public.governance_translations,
  public.navigation_items,   public.navigation_translations,
  public.expertise_domains,  public.expertise_translations,
  public.services,           public.service_translations,
  public.publications,       public.publication_translations,
  public.news,               public.news_translations,
  public.partnership_types,  public.partnership_translations,
  public.partnership_axes,   public.partnership_axis_translations,
  public.founder_translations
from service_role;
