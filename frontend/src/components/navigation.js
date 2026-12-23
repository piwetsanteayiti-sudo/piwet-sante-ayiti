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
 * Structure du menu statique : 7 rubriques de la maquette, dont 2 regroupements
 * (même arbre que les migrations 0014 et 0015 ; routes séparées, § 4.2).
 * « Recherche et publications » mène directement au catalogue : la page
 * « Recherche » y est fusionnée (décision du 23/12/2026).
 */
const STATIC_MENU = [
  'home',
  { group: 'about', children: ['about', 'founder'] },
  'expertise',
  'services',
  { key: 'publications', label: 'navGroups.researchPublications' },
  { group: 'partnershipsContact', children: ['partnerships', 'contact'] },
  'news',
]

function staticEntry(t, key, label = `nav.${key}`) {
  const page = PAGES.find((p) => p.key === key)
  const { res, usedLng } = translateWithDetails(t, label)
  return { route: page.path ? `/${page.path}` : '/', label: res, locale: usedLng, children: [] }
}

/** Menu statique (HTML pré-rendu, API indisponible) : pages du § 4.1. */
export function staticNavigation(t) {
  return STATIC_MENU.map((entry) => {
    if (typeof entry === 'string') return staticEntry(t, entry)
    if (entry.key) return staticEntry(t, entry.key, entry.label)
    const { res, usedLng } = translateWithDetails(t, `navGroups.${entry.group}`)
    return { route: null, label: res, locale: usedLng, children: entry.children.map((key) => staticEntry(t, key)) }
  })
}

/**
 * Liens utiles du pied de page : les huit de la maquette (p. 9), deux colonnes
 * de quatre (décision du 23/12/2026, pied de page à l'identique de la maquette).
 * Les autres pages du menu (recherche, fondateur, pages ajoutées par
 * l'administration) restent accessibles par le menu et le plan du site.
 */
const USEFUL_LINKS = ['/', '/a-propos', '/expertise', '/services', '/publications', '/partenariats', '/actualites', '/contact']

/** Liens utiles du pied de page : pages du menu présentes dans la liste ci-dessus, dans son ordre. */
export function usefulLinks(items) {
  const pages = flattenNavigation(items)
  return USEFUL_LINKS.map((route) => pages.find((page) => page.route === route)).filter(Boolean)
}

/** Toutes les pages du menu, regroupements dépliés (pied de page, menu « Plus »). */
export function flattenNavigation(items) {
  return items.flatMap((item) => [...(item.route ? [item] : []), ...flattenNavigation(item.children ?? [])])
}

/** Route de l'API (« /a-propos ») → chemin localisé (« /fr/a-propos »). */
export function navigationHref(locale, route) {
  return localizedPath(locale, route.replace(/^\/+/, ''))
}
