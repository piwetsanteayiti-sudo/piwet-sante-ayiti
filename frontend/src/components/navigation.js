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

/** Menu statique (HTML pré-rendu, API indisponible) : pages du § 4.1. */
export function staticNavigation(t) {
  return PAGES.map((page) => {
    const { res, usedLng } = translateWithDetails(t, `nav.${page.key}`)
    return { route: page.path ? `/${page.path}` : '/', label: res, locale: usedLng, children: [] }
  })
}

/** Route de l'API (« /a-propos ») → chemin localisé (« /fr/a-propos »). */
export function navigationHref(locale, route) {
  return localizedPath(locale, route.replace(/^\/+/, ''))
}
