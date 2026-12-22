-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0012 : index de performance (M9)
-- Réf. : cahier V2.0 § 15.2 (index), § 18.4 (performance) ;
--        threat-model.md M23.
--
-- Revue des requêtes de l'API (sous-étape 5 du module M9) : les routes
-- publiques ont déjà leurs index (statut et ordre, slug, statut et date,
-- traductions par contenu et langue, recherche plein texte). Deux index
-- manquaient pour des tables qui grandiront :
--   * media_assets (created_at desc) : liste des médias de l'administration,
--     triée du plus récent au plus ancien et paginée ;
--   * expertise_domains (image_id) : clé étrangère vers media_assets
--     (ON DELETE RESTRICT) lue pour savoir si un média est utilisé et
--     vérifiée à chaque suppression de média ; les autres références
--     (publications.cover_id, pdf_id, news.cover_id) ont déjà leur index.
--
-- Aucune table, aucune politique ni aucun droit modifié. Rejouable.
-- =============================================================================

create index if not exists media_assets_created_idx on public.media_assets (created_at desc);
create index if not exists expertise_domains_image_idx on public.expertise_domains (image_id);
