-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0005 : publication du profil du fondateur
--
-- Décision du 21/12/2026 : l'institution valide le profil du fondateur
-- (cahier § 6.2) tel qu'il figure dans 0002 (nom, fonction, formation,
-- présentation courte) et fournit le portrait officiel (servi par le site,
-- frontend/src/assets/fondateur-portrait-*.webp, en attendant le module
-- Médias). Le profil passe de 'draft' à 'published'.
--
-- Traductions HT, ES et EN : PROPOSÉES par l'équipe de développement, à
-- relire par des locuteurs natifs (docs/04-design-ux-ui/traductions-a-fournir.md),
-- corrigeables par PUT /admin/founder/translations/:locale.
--
-- Aucune table ni aucun droit créé. Rejouable : seul un profil encore en
-- brouillon est publié (un profil archivé ou déjà publié n'est pas modifié) ;
-- « on conflict do nothing » ne remplace aucune traduction existante.
-- =============================================================================

update public.founder_profile
set status = 'published',
    published_at = coalesce(published_at, now())
where singleton = true
  and status = 'draft';

insert into public.founder_translations (founder_id, locale, role, education, short_bio)
select f.id, v.locale, v.role, v.education, v.short_bio
from (values
  ('ht', 'Fondatè – Prezidan Direktè Jeneral',
   array['Lisans nan Jesyon Sèvis Sante',
         'Teknisyen inivèsitè nan Pratik kadyoloji',
         'Metriz nan Sante piblik (an kou)'],
   'Espesyalis nan jesyon sèvis sante, nan sante piblik ak nan pwojè sanitè ; se li ki te kreye vizyon estratejik PIWÈT SANTE AYITI.'),
  ('es', 'Fundador – Presidente y Director General',
   array['Licenciatura en Gestión de Servicios de Salud',
         'Técnico universitario en Prácticas cardiológicas',
         'Máster en Salud Pública (en curso)'],
   'Especialista en gestión de servicios de salud, salud pública y proyectos sanitarios; origen de la visión estratégica de PIWÈT SANTE AYITI.'),
  ('en', 'Founder – President and Chief Executive Officer',
   array['Bachelor''s degree in Health Services Management',
         'University technician in Cardiology Practice',
         'Master of Public Health (in progress)'],
   'Specialist in health services management, public health and health projects; the originator of PIWÈT SANTE AYITI''s strategic vision.')
) as v (locale, role, education, short_bio)
cross join public.founder_profile f
where f.singleton = true
on conflict (founder_id, locale) do nothing;
