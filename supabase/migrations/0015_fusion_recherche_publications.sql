-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0015 : fusion « Recherche » et « Publications »
-- Réf. : maquette « plateforme web, toutes pages » p. 1 (7 rubriques) ;
--        cahier V2.0 § 4.1, § 8 et § 13.4 ; 0001 et 0014 (navigation).
--
-- Décision du 23/12/2026 : la page /recherche ne présentait que les
-- publications récentes et un lien vers le catalogue ; elle est fusionnée
-- dans /publications, qui devient « Recherche et publications ». Le
-- frontend redirige /recherche vers /publications (redirection permanente).
--
-- Menu : la rubrique « Recherche et publications » devient une entrée
-- directe vers /publications, au même rang (sort_order 50) :
--   * /publications revient au premier niveau, avec le libellé de la rubrique ;
--   * l'entrée /recherche et l'ancienne rubrique (route nulle) sont archivées
--     et masquées, pas supprimées : l'administration peut les consulter ou
--     les supprimer depuis /admin/navigation.
--
-- Données seulement : aucune table, aucun droit ni aucune politique RLS ne
-- change. Les entrées archivées ne sont plus lues par le public (politiques
-- de 0001 : lecture anonyme des seules entrées publiées ; l'API filtre aussi
-- status = 'published' et visible = true).
--
-- Libellés HT, ES et EN repris de la rubrique de 0014, à relire par
-- l'institution.
--
-- Rejouable : sans effet si /publications est déjà au premier niveau.
-- =============================================================================

do $$
declare
  rubrique uuid;
begin
  if not exists (
    select 1 from public.navigation_items
    where route = '/publications' and parent_id is not null
  ) then
    return;
  end if;

  select parent_id into rubrique
  from public.navigation_items
  where route = '/publications';

  -- /publications au premier niveau, à la place de la rubrique.
  update public.navigation_items
  set parent_id = null, sort_order = 50
  where route = '/publications';

  insert into public.navigation_translations (item_id, locale, label)
  select id, v.locale, v.label
  from public.navigation_items
  cross join (values
    ('fr', 'Recherche et publications'),
    ('ht', 'Rechèch ak piblikasyon'),
    ('es', 'Investigación y publicaciones'),
    ('en', 'Research and publications')
  ) as v (locale, label)
  where route = '/publications'
  on conflict (item_id, locale) do update set label = excluded.label;

  -- Ancienne page « Recherche » : archivée, masquée et détachée.
  update public.navigation_items
  set parent_id = null, visible = false, status = 'archived'
  where route = '/recherche';

  -- Ancienne rubrique, désormais vide : archivée et masquée.
  update public.navigation_items
  set visible = false, status = 'archived'
  where id = rubrique
    and route is null
    and not exists (select 1 from public.navigation_items enfant where enfant.parent_id = rubrique);
end
$$;
