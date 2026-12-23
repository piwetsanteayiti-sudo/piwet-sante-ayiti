-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0013 : infolettre (M8)
-- Réf. : cahier V2.0 § 9 (infolettre), § 15.1 (newsletter_subscribers),
--        § 17 ; matrice-permissions.md (Infolettre, notes 11, 13, 14) ;
--        politique-securite.md § 5.1 (conservation) ; threat-model.md M02,
--        M10, M16, M17 ; CLAUDE.md règles 1, 4 et 6.
--
-- Table private.newsletter_subscribers (Confidentiel) : même modèle d'accès
-- que private.contact_messages (0007) — verrous du schéma, des droits SQL et
-- de la RLS sans politique ; seule l'API (service_role) y accède.
--
-- Décisions de la sous-étape 0 du module M8 (22/12/2026) :
--   * double confirmation : inscription « en attente », confirmée par un
--     lien envoyé par e-mail, valable 48 h ;
--   * jetons de confirmation et de désabonnement : générés par l'API, seule
--     leur empreinte SHA-256 (64 caractères hexadécimaux) est stockée ; un
--     vol de la table ne donne aucun lien utilisable ;
--   * contre le bombardement d'une adresse : au plus un e-mail de
--     confirmation par heure et par adresse, plafond quotidien global fixé
--     par l'API ; une adresse déjà confirmée ne reçoit rien ; la réponse
--     publique est la même dans tous les cas (fonction ci-dessous) ;
--   * consentement obligatoire, avec la version du texte accepté ;
--   * conservation : désabonnés supprimés 30 jours après le désabonnement,
--     inscriptions jamais confirmées après 7 jours (purge planifiée).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Abonnés (Confidentiel, schéma private)
-- -----------------------------------------------------------------------------
create table private.newsletter_subscribers (
  id                     uuid primary key default gen_random_uuid(),
  email                  text not null unique
                         check (email = lower(btrim(email))
                                and char_length(email) <= 254
                                and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  locale                 text not null check (locale in ('ht', 'fr', 'es', 'en')),
  status                 text not null default 'pending'
                         check (status in ('pending', 'confirmed', 'unsubscribed')),
  consent_version        text not null check (consent_version ~ '^v[0-9]{1,3}$'),
  consent_at             timestamptz not null,
  confirm_token_hash     text check (confirm_token_hash ~ '^[0-9a-f]{64}$'),
  confirm_expires_at     timestamptz,
  unsubscribe_token_hash text not null unique check (unsubscribe_token_hash ~ '^[0-9a-f]{64}$'),
  confirmation_sent_at   timestamptz,
  confirmed_at           timestamptz,
  unsubscribed_at        timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint newsletter_en_attente_exige_jeton check (
    status <> 'pending' or (confirm_token_hash is not null and confirm_expires_at is not null)),
  constraint newsletter_confirme_exige_date check (
    status <> 'confirmed' or (confirmed_at is not null and confirm_token_hash is null)),
  constraint newsletter_desabonne_exige_date check (
    status <> 'unsubscribed' or (unsubscribed_at is not null and confirm_token_hash is null))
);

comment on table private.newsletter_subscribers is
  'Confidentiel. Jetons stockés en empreinte SHA-256 seulement. Conservation : désabonnés 30 jours, non confirmés 7 jours (politique-securite.md § 5.1).';

create unique index newsletter_confirm_token_idx on private.newsletter_subscribers (confirm_token_hash)
  where confirm_token_hash is not null;
create index newsletter_status_idx        on private.newsletter_subscribers (status, created_at desc);
create index newsletter_sent_at_idx       on private.newsletter_subscribers (confirmation_sent_at);
create index newsletter_unsubscribed_idx  on private.newsletter_subscribers (unsubscribed_at)
  where status = 'unsubscribed';

create trigger newsletter_subscribers_updated_at before update on private.newsletter_subscribers
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. RLS et droits : aucune lecture ni écriture par public, anon ou
--    authenticated ; aucune politique (verrou 3, M02).
-- -----------------------------------------------------------------------------
alter table private.newsletter_subscribers enable row level security;
revoke all on private.newsletter_subscribers from public, anon, authenticated;
grant select, insert, update, delete on private.newsletter_subscribers to service_role;

-- -----------------------------------------------------------------------------
-- 3. Inscription (POST /newsletter/subscriptions), atomique :
--    renvoie 'send' si l'API doit envoyer l'e-mail de confirmation (jetons
--    fournis par l'API, enregistrés en empreinte), 'skip' sinon (adresse
--    déjà confirmée, e-mail envoyé il y a moins d'une heure, plafond
--    quotidien atteint, inscription simultanée). L'API répond au visiteur de
--    la même façon dans les deux cas.
--    Le jeton de désabonnement est renouvelé à chaque envoi : le lien de
--    désabonnement figure dans chaque e-mail.
-- -----------------------------------------------------------------------------
create or replace function private.newsletter_subscribe(
  p_email            text,
  p_locale           text,
  p_consent_version  text,
  p_confirm_hash     text,
  p_unsubscribe_hash text,
  p_daily_cap        integer
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  current private.newsletter_subscribers%rowtype;
  existing boolean;
  sent_today integer;
begin
  if p_daily_cap is null or p_daily_cap < 1 or p_daily_cap > 10000 then
    raise exception 'plafond quotidien invalide' using errcode = '22023';
  end if;

  select * into current
  from private.newsletter_subscribers
  where email = lower(btrim(p_email))
  for update;
  -- FOUND est mémorisé : la requête de comptage ci-dessous le remplace.
  existing := found;

  if existing and current.status = 'confirmed' then
    return 'skip';
  end if;
  if existing and current.status = 'pending'
     and current.confirmation_sent_at > now() - interval '1 hour' then
    return 'skip';
  end if;

  select count(*) into sent_today
  from private.newsletter_subscribers
  where confirmation_sent_at > now() - interval '1 day';
  if sent_today >= p_daily_cap then
    return 'skip';
  end if;

  if existing then
    update private.newsletter_subscribers
    set status = 'pending',
        locale = p_locale,
        consent_version = p_consent_version,
        consent_at = now(),
        confirm_token_hash = p_confirm_hash,
        confirm_expires_at = now() + interval '48 hours',
        unsubscribe_token_hash = p_unsubscribe_hash,
        confirmation_sent_at = now(),
        confirmed_at = null,
        unsubscribed_at = null
    where id = current.id;
  else
    begin
      insert into private.newsletter_subscribers
        (email, locale, status, consent_version, consent_at, confirm_token_hash,
         confirm_expires_at, unsubscribe_token_hash, confirmation_sent_at)
      values
        (lower(btrim(p_email)), p_locale, 'pending', p_consent_version, now(), p_confirm_hash,
         now() + interval '48 hours', p_unsubscribe_hash, now());
    exception when unique_violation then
      -- Inscription simultanée de la même adresse : la première l'emporte.
      return 'skip';
    end;
  end if;
  return 'send';
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Confirmation (POST /newsletter/confirmations) : 'ok' si un jeton en
--    attente et non expiré correspond, 'invalid' sinon (inconnu, expiré ou
--    déjà utilisé : la réponse ne distingue pas les cas).
-- -----------------------------------------------------------------------------
create or replace function private.newsletter_confirm(p_confirm_hash text)
returns text
language plpgsql
set search_path = ''
as $$
begin
  update private.newsletter_subscribers
  set status = 'confirmed',
      confirmed_at = now(),
      confirm_token_hash = null,
      confirm_expires_at = null
  where confirm_token_hash = p_confirm_hash
    and status = 'pending'
    and confirm_expires_at > now();
  return case when found then 'ok' else 'invalid' end;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Désabonnement (POST /newsletter/unsubscriptions) : 'ok' si le jeton
--    correspond (aussi pour un désabonnement déjà fait : le lien reste sans
--    effet de bord), 'invalid' sinon.
-- -----------------------------------------------------------------------------
create or replace function private.newsletter_unsubscribe(p_unsubscribe_hash text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  matched integer;
begin
  update private.newsletter_subscribers
  set status = 'unsubscribed',
      unsubscribed_at = now(),
      confirm_token_hash = null,
      confirm_expires_at = null
  where unsubscribe_token_hash = p_unsubscribe_hash
    and status in ('pending', 'confirmed');
  get diagnostics matched = row_count;
  if matched > 0 then
    return 'ok';
  end if;
  if exists (select 1 from private.newsletter_subscribers
             where unsubscribe_token_hash = p_unsubscribe_hash and status = 'unsubscribed') then
    return 'ok';
  end if;
  return 'invalid';
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Conservation (politique-securite.md § 5.1) : suppression des désabonnés
--    depuis plus de p_unsubscribed_days jours (30 par défaut) et des
--    inscriptions jamais confirmées dont le dernier e-mail de confirmation
--    date de plus de p_pending_days jours (7 par défaut). L'appelant journalise l'opération.
-- -----------------------------------------------------------------------------
create or replace function private.purge_newsletter_subscribers(
  p_unsubscribed_days integer default 30,
  p_pending_days      integer default 7
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  deleted integer;
begin
  if p_unsubscribed_days is null or p_unsubscribed_days < 1 or p_unsubscribed_days > 3650
     or p_pending_days is null or p_pending_days < 1 or p_pending_days > 365 then
    raise exception 'durée de conservation invalide' using errcode = '22023';
  end if;
  delete from private.newsletter_subscribers
  where (status = 'unsubscribed' and unsubscribed_at < now() - make_interval(days => p_unsubscribed_days))
     or (status = 'pending'
         and coalesce(confirmation_sent_at, created_at) < now() - make_interval(days => p_pending_days));
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

revoke all on function private.newsletter_subscribe(text, text, text, text, text, integer) from public, anon, authenticated;
revoke all on function private.newsletter_confirm(text) from public, anon, authenticated;
revoke all on function private.newsletter_unsubscribe(text) from public, anon, authenticated;
revoke all on function private.purge_newsletter_subscribers(integer, integer) from public, anon, authenticated;
grant execute on function private.newsletter_subscribe(text, text, text, text, text, integer) to service_role;
grant execute on function private.newsletter_confirm(text) to service_role;
grant execute on function private.newsletter_unsubscribe(text) to service_role;
grant execute on function private.purge_newsletter_subscribers(integer, integer) to service_role;
