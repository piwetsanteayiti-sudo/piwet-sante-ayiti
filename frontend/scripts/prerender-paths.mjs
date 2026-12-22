/**
 * Fiches à pré-rendre (M9) : slugs des contenus publiés, lus dans l'API
 * publique au moment du build. Utilisé par react-router.config.js (et par la
 * génération du sitemap). Aucune donnée non publiée : l'API ne renvoie que le
 * publié. Toute erreur (API absente, réponse inattendue) donne une liste vide
 * pour ce contenu : le build continue avec les pages fixes.
 */
import { LOCALES, localizedPath } from '../src/config/site.js'

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * Fiche de réserve : React Router exige qu'une route à `loader` ait au moins
 * une adresse pré-rendue. Sans contenu publié (ou sans API au build), cette
 * adresse est pré-rendue à la place ; son loader n'appelle pas l'API, la page
 * affiche « introuvable » (noindex) et le script de fin de build supprime ses
 * fichiers. Le tiret initial la rend impossible comme vrai slug.
 */
export const PLACEHOLDER_SLUG = '-reserve'

/** Segments d'URL des fiches pré-rendues. */
export const CONTENT_SEGMENTS = ['expertise', 'services', 'publications', 'actualites']
const TIMEOUT_MS = 10_000

/** GET JSON public avec délai ; null en cas d'échec. */
async function getJson(base, path) {
  try {
    const res = await fetch(`${base.replace(/\/+$/, '')}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    return res.ok ? await res.json() : null
  } catch {
    return null
  }
}

/** Slugs valides d'une liste [{ slug }] ; les autres sont ignorés. */
const slugsOf = (items) =>
  Array.isArray(items) ? [...new Set(items.map((i) => i?.slug).filter((s) => typeof s === 'string' && SLUG.test(s)))] : []

/** Toutes les pages d'une liste paginée (limit 50, 20 pages au plus). */
async function allPages(base, path) {
  const items = []
  for (let page = 1; page <= 20; page++) {
    const body = await getJson(base, `${path}?locale=fr&limit=50&page=${page}`)
    if (!body || !Array.isArray(body.data)) break
    items.push(...body.data)
    if (page >= (body.meta?.totalPages ?? 1)) break
  }
  return items
}

/** Slugs publiés par type de contenu (segment d'URL du site → slugs). */
export async function contentSlugs(apiUrl) {
  if (!apiUrl || !/^https?:\/\//.test(apiUrl)) return {}
  const [expertise, services, publications, news] = await Promise.all([
    getJson(apiUrl, '/expertise?locale=fr'),
    getJson(apiUrl, '/services?locale=fr'),
    allPages(apiUrl, '/publications'),
    allPages(apiUrl, '/news'),
  ])
  return {
    expertise: slugsOf(expertise),
    services: slugsOf(services),
    publications: slugsOf(publications),
    actualites: slugsOf(news),
  }
}

/**
 * Chemins des fiches dans les quatre langues ; pour un contenu sans fiche
 * publiée, la seule fiche de réserve (en français).
 */
export async function contentPaths(apiUrl) {
  const slugs = await contentSlugs(apiUrl)
  return CONTENT_SEGMENTS.flatMap((segment) => {
    const list = slugs[segment] ?? []
    if (list.length === 0) return [localizedPath('fr', `${segment}/${PLACEHOLDER_SLUG}`)]
    return list.flatMap((slug) => LOCALES.map((locale) => localizedPath(locale, `${segment}/${slug}`)))
  })
}
