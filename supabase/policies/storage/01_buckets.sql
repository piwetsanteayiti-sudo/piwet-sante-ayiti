-- =============================================================================
-- PIWÈT SANTE AYITI — Buckets Supabase Storage
-- Statut : INTÉGRÉ dans supabase/migrations/0006_publications_medias.sql (M3).
--          Ce fichier reste la référence commentée.
-- Réf.   : cahier V2.0 § 15.4 ; politique-securite.md § 5.2 et § 9 ;
--          threat-model.md M14, M15 ; auth-rbac/matrice-permissions.md (Médias)
--
-- Les tailles et types sont aussi contrôlés par l'API (type MIME + extension +
-- signature du fichier) ; les limites des buckets sont une seconde barrière.
-- SVG volontairement exclus (XSS stocké, menace M07 / M14).
-- Tailles retenues (décision du 20/12/2026) : images 5 Mo, PDF 20 Mo.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  -- Logo, couvertures publiques, images de pages, icônes.
  ('public-site-media', 'public-site-media', true,
   5242880,                                        -- 5 Mo
   array['image/webp', 'image/jpeg', 'image/png']),

  -- PDF réellement publiés. Un fichier n'y est déposé qu'au moment où la
  -- publication passe à 'published', et en est retiré à la dépublication ou à
  -- l'archivage (voir 02_policies_objets.sql, section « Garantie »).
  ('public-publications', 'public-publications', true,
   20971520,                                       -- 20 Mo
   array['application/pdf']),

  -- Brouillons, fichiers internes, médias non publiés. Privé.
  -- Accès uniquement par URL signée de courte durée générée par l'API.
  ('private-editorial', 'private-editorial', false,
   20971520,                                       -- 20 Mo
   array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
