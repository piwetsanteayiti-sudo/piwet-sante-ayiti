-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0016 : droits de public.rls_auto_enable()
-- Réf. : threat-model.md M02 ; supabase/policies/rls/99_verifications.sql
--        (contrôles 9 et 14) ; CLAUDE.md, règle 6.
--
-- public.rls_auto_enable() n'est créée par AUCUNE de nos migrations : Supabase
-- l'ajoute quand le projet est créé avec l'option « activer la RLS
-- automatiquement sur les nouvelles tables ». C'est une fonction d'event
-- trigger (ensure_rls, ddl_command_end), SECURITY DEFINER, search_path fixé,
-- qui active la RLS sur toute nouvelle table du schéma public. Elle protège
-- la base et reste en place.
--
-- Constat du 23/12/2026 sur le projet réel : EXECUTE accordé à public, anon
-- et authenticated (droits par défaut de Supabase). Une fonction d'event
-- trigger ne peut pas être appelée directement (ni en SQL, ni par l'API) :
-- le risque est quasi nul, mais les contrôles 9 et 14 la signalent à juste
-- titre. On retire ces droits : le déclenchement par PostgreSQL ne vérifie pas
-- EXECUTE, la fonction continue donc d'agir.
--
-- Sans effet si la fonction n'existe pas (projet créé sans l'option, base de
-- la démo PGlite, CI). Rejouable.
-- =============================================================================

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
