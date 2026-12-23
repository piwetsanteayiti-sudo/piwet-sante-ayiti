-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0014 : menu principal regroupé (refonte UX/UI)
-- Réf. : maquette « plateforme web, toutes pages » p. 1 (7 rubriques) ;
--        cahier V2.0 § 4.1 et § 4.2 (routes séparées) ; 0001 (navigation).
--
-- Décision du 22/12/2026 (refonte UX/UI, étape 2) : le menu passe de 10
-- entrées à plat à 7 rubriques, comme la maquette :
--   Accueil · À propos ▾ · Domaines d'expertise · Nos services ·
--   Recherche et publications ▾ · Partenariats et contact ▾ · Actualités
-- Les routes restent séparées (§ 4.2) : chaque page garde son adresse ;
-- seules trois entrées de regroupement (route nulle, prévues par 0001) sont
-- ajoutées et les pages concernées y sont rattachées par parent_id.
--
-- Données seulement : aucune table, aucun droit ni aucune politique RLS ne
-- change (les nouvelles lignes suivent les politiques de 0001 : lecture
-- anonyme des seules entrées publiées). Le menu reste administrable
-- (/admin/navigation, deux niveaux au plus).
--
-- Libellés HT, ES et EN proposés par l'équipe de développement, à relire
-- par l'institution (comme 0004).
--
-- Rejouable : sans effet si /fondateur est déjà rattaché à une rubrique.
-- =============================================================================

do $$
declare
  groupe_a_propos  uuid;
  groupe_recherche uuid;
  groupe_contact   uuid;
begin
  if exists (
    select 1 from public.navigation_items
    where route = '/fondateur' and parent_id is not null
  ) then
    return;
  end if;

  insert into public.navigation_items (route, sort_order, visible, status)
  values (null, 20, true, 'published')
  returning id into groupe_a_propos;

  insert into public.navigation_items (route, sort_order, visible, status)
  values (null, 50, true, 'published')
  returning id into groupe_recherche;

  insert into public.navigation_items (route, sort_order, visible, status)
  values (null, 70, true, 'published')
  returning id into groupe_contact;

  insert into public.navigation_translations (item_id, locale, label) values
    (groupe_a_propos,  'fr', 'À propos'),
    (groupe_a_propos,  'ht', 'Konsènan nou'),
    (groupe_a_propos,  'es', 'Nosotros'),
    (groupe_a_propos,  'en', 'About'),
    (groupe_recherche, 'fr', 'Recherche et publications'),
    (groupe_recherche, 'ht', 'Rechèch ak piblikasyon'),
    (groupe_recherche, 'es', 'Investigación y publicaciones'),
    (groupe_recherche, 'en', 'Research and publications'),
    (groupe_contact,   'fr', 'Partenariats et contact'),
    (groupe_contact,   'ht', 'Patenarya ak kontak'),
    (groupe_contact,   'es', 'Alianzas y contacto'),
    (groupe_contact,   'en', 'Partnerships and contact');

  -- L'ordre dans chaque rubrique suit le sort_order existant (0001).
  update public.navigation_items set parent_id = groupe_a_propos
  where route in ('/a-propos', '/fondateur');

  update public.navigation_items set parent_id = groupe_recherche
  where route in ('/recherche', '/publications');

  update public.navigation_items set parent_id = groupe_contact
  where route in ('/partenariats', '/contact');
end
$$;
