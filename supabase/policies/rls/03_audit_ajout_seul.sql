-- =============================================================================
-- PIWÈT SANTE AYITI — Journal d'audit en ajout seul
-- Statut : BROUILLON, NON APPLIQUÉ. À intégrer dans les migrations.
-- Réf.   : politique-securite.md § 8.3 ; threat-model.md M18
--
-- La clé service_role ignore la RLS mais reste soumise aux droits SQL :
-- retirer UPDATE et DELETE empêche l'API (et une clé service_role volée)
-- de modifier ou d'effacer l'historique.
-- La purge planifiée (conservation 12 mois, décision du 20/12/2026) s'exécute avec le rôle
-- propriétaire (postgres), par exemple via pg_cron.
-- =============================================================================

revoke update, delete, truncate on private.audit_logs from service_role;
grant  select, insert            on private.audit_logs to   service_role;

-- Purge planifiée (exemple, à activer lors de la mise en production) :
-- select cron.schedule(
--   'purge-audit-logs',
--   '0 3 * * *',
--   $$ delete from private.audit_logs where created_at < now() - interval '12 months' $$
-- );
