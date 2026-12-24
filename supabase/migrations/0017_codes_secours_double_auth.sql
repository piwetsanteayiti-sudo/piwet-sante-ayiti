-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0017 : codes de secours de la double
-- authentification
-- Réf. : threat-model.md M11, M12 et M27 ; politique-securite.md § 3 ;
--        premier-administrateur.md § 5 ; CLAUDE.md, règle 6.
--
-- Supabase Auth ne fournit pas de codes de secours. Sans eux, un téléphone
-- TOTP perdu bloque le compte jusqu'à l'intervention du détenteur du projet
-- Supabase. Chaque compte d'administration peut donc générer 10 codes à
-- usage unique (page « Mon compte ») :
--   * générés par l'API (aléa cryptographique, 80 bits par code), montrés
--     UNE seule fois ; seule leur empreinte SHA-256 est stockée ici ;
--   * une nouvelle génération remplace tous les codes précédents (lot) ;
--   * un code utilisé est marqué (used_at) et ne sert plus jamais ; l'API
--     retire alors le facteur TOTP du compte, qui doit en activer un nouveau.
--
-- Table confidentielle (schéma private) : aucun accès pour anon ni
-- authenticated, aucune politique RLS ; seule l'API (service_role) y accède.
-- =============================================================================

create table private.mfa_recovery_codes (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references private.admin_profiles (id) on delete cascade,
  -- Lot de génération : une régénération insère un nouveau lot, puis
  -- supprime les autres (jamais de compte sans codes en cas d'échec).
  batch_id    uuid not null,
  code_hash   text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz not null default now(),
  used_at     timestamptz,
  unique (profile_id, code_hash)
);

create index mfa_recovery_codes_unused_idx
  on private.mfa_recovery_codes (profile_id)
  where used_at is null;

alter table private.mfa_recovery_codes enable row level security;
revoke all on private.mfa_recovery_codes from public, anon, authenticated;
grant select, insert, update, delete on private.mfa_recovery_codes to service_role;
