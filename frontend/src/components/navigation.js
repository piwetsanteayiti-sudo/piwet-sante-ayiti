import { PAGES, localizedPath } from '../config/site.js'
import { translateWithDetails } from '../i18n/details.js'

/**
 * Remplace le préfixe de langue du chemin courant : la page est conservée
 * (§ 10.4, décision B1). Paramètres de requête et ancre sont gardés.
 */
export function switchLocalePath(pathname, search, hash, locale) {
  const segments = normalizePath(pathname).split('/')
  segments[1] = locale
  return `${segments.join('/')}${search}${hash}`
}

/** Chemin sans « / » final (forme canonique des URL du site). */
export function normalizePath(pathname) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
}

/**
 * Structure du menu statique : 7 rubriques de la maquette, dont 3 regroupements
 * (même arbre que la migration 0014 ; routes séparées, § 4.2).
 */
const STATIC_MENU = [
  'home',
  { group: 'about', children: ['about', 'founder'] },
  'expertise',
  'services',
  { group: 'researchPublications', children: ['research', 'publications'] },
  { group: 'partnershipsContact', children: ['partnerships', 'contact'] },
  'news',
]

function staticEntry(t, key) {
  const page = PAGES.find((p) => p.key === key)
  const { res, usedLng } = translateWithDetails(t, `nav.${key}`)
  return { route: page.path ? `/${page.path}` : '/', label: res, locale: usedLng, children: [] }
}

/** Menu statique (HTML pré-rendu, API indisponible) : pages du § 4.1. */
export function staticNavigation(t) {
  return STATIC_MENU.map((entry) => {
    if (typeof entry === 'string') return staticEntry(t, entry)
    const { res, usedLng } = translateWithDetails(t, `navGroups.${entry.group}`)
    return { route: null, label: res, locale: usedLng, children: entry.children.map((key) => staticEntry(t, key)) }
  })
}

/**
 * Ordre des liens utiles du pied de page (refonte UX/UI, étape 3). Les pages
 * du menu qui n'y figurent pas (ajoutées par l'administration) suivent, dans
 * l'ordre du menu.
 */
const USEFUL_LINKS_ORDER = [
  '/',
  '/a-propos',
  '/expertise',
  '/services',
  '/recherche',
  '/publications',
  '/partenariats',
  '/actualites',
  '/contact',
  '/fondateur',
]

/** Liens utiles du pied de page : pages du menu dans l'ordre ci-dessus. */
export function usefulLinks(items) {
  const rank = (route) => {
    const index = USEFUL_LINKS_ORDER.indexOf(route)
    return index === -1 ? USEFUL_LINKS_ORDER.length : index
  }
  return flattenNavigation(items)
    .map((page, position) => ({ page, position }))
    .sort((a, b) => rank(a.page.route) - rank(b.page.route) || a.position - b.position)
    .map(({ page }) => page)
}

/** Toutes les pages du menu, regroupements dépliés (pied de page, menu « Plus »). */
export function flattenNavigation(items) {
  return items.flatMap((item) => [...(item.route ? [item] : []), ...flattenNavigation(item.children ?? [])])
}

/** Route de l'API (« /a-propos ») → chemin localisé (« /fr/a-propos »). */
export function navigationHref(locale, route) {
  return localizedPath(locale, route.replace(/^\/+/, ''))
}
