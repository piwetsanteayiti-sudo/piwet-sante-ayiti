import { SEARCH_PAGE_PATH, localizedPath } from '../../config/site.js'
import { SEARCH_TYPES } from '../../services/api/content.js'

export { SEARCH_TYPES }

/**
 * Recherche globale (M6, cahier § 10.2) : lecture de l'URL, destination des
 * résultats et repérage des mots cherchés dans un extrait. Les règles
 * reprennent celles de l'API (GET /search), qui revalide tout.
 */

/** Chemin de la page de résultats (sans préfixe de langue). */
export const SEARCH_PATH = SEARCH_PAGE_PATH
export const SEARCH_Q_MIN = 2
export const SEARCH_Q_MAX = 100
export const SEARCH_PAGE_SIZE = 10
const MAX_PAGE = 1000
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Saisie normalisée comme le fait l'API : blancs ramenés à une espace, bords retirés, 100 caractères. */
export function normalizeQuery(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SEARCH_Q_MAX)
    .trim()
}

/** true si la saisie peut être envoyée à l'API (2 caractères au moins, sans caractère de contrôle). */
export function isSearchable(q) {
  // eslint-disable-next-line no-control-regex
  return q.length >= SEARCH_Q_MIN && !/[\u0000-\u001f\u007f-\u009f]/.test(q)
}

/** État de la recherche lu dans l'URL (?q=&type=&page=) ; une valeur invalide est ignorée. */
export function readSearchParams(searchParams) {
  const q = normalizeQuery(searchParams.get('q'))
  const type = searchParams.get('type')
  const page = Number(searchParams.get('page'))
  return {
    q,
    type: SEARCH_TYPES.includes(type) ? type : null,
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  }
}

/** Chaîne de requête d'un état de recherche (valeurs par défaut omises). */
export function searchToQuery({ q, type, page }) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (type) params.set('type', type)
  if (page && page > 1) params.set('page', String(page))
  const search = params.toString()
  return search ? `?${search}` : ''
}

/** Lien vers la page de résultats d'une saisie. */
export function searchHref(locale, q) {
  return `${localizedPath(locale, SEARCH_PATH)}${searchToQuery({ q: normalizeQuery(q) })}`
}

/**
 * Destination d'un résultat, construite à partir du type et d'un slug
 * vérifié (jamais d'URL reçue telle quelle). null si le résultat est mal
 * formé : il n'est alors pas affiché comme lien.
 */
export function resultPath(locale, result) {
  if (!result || !SLUG_PATTERN.test(result.slug ?? '')) return null
  switch (result.type) {
    case 'page':
      if (result.pageType === 'home') return localizedPath(locale)
      if (result.pageType === 'about') return localizedPath(locale, 'a-propos')
      if (result.pageType === 'about_section') return `${localizedPath(locale, 'a-propos')}#apropos-${result.slug}`
      return null
    case 'expertise':
      return localizedPath(locale, `expertise/${result.slug}`)
    case 'service':
      return localizedPath(locale, `services/${result.slug}`)
    case 'publication':
      return localizedPath(locale, `publications/${result.slug}`)
    case 'news':
      return localizedPath(locale, `actualites/${result.slug}`)
    default:
      return null
  }
}

/** Caractère sans accent et en minuscules (même repli que l'index de recherche). */
const foldChar = (c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Mots de la saisie à repérer : sans guillemets ni exclusions (« -mot »), 2 caractères au moins. */
export function queryTerms(q) {
  const words = normalizeQuery(q)
    .split(' ')
    .filter((w) => !w.startsWith('-'))
    .map((w) => [...w.replace(/^["'«(]+|["'»)]+$/g, '')].map(foldChar).join(''))
    .filter((w) => w.length >= 2 && w !== 'or')
  return [...new Set(words)].sort((a, b) => b.length - a.length)
}

/**
 * Découpe un texte en segments { text, match } : les mots cherchés sont
 * repérés sans tenir compte des accents ni de la casse. Le texte d'origine
 * est conservé ; l'affichage reste du texte échappé par React (aucun HTML).
 */
export function highlightParts(text, q) {
  const source = String(text ?? '')
  const terms = queryTerms(q)
  if (!source || terms.length === 0) return source ? [{ text: source, match: false }] : []

  // Texte replié caractère par caractère, avec l'indice d'origine de chaque position.
  let folded = ''
  const origin = []
  const chars = [...source]
  let offset = 0
  for (const c of chars) {
    const f = foldChar(c)
    for (let k = 0; k < f.length; k++) origin.push(offset)
    folded += f
    offset += c.length
  }
  origin.push(source.length)

  const marks = new Array(source.length).fill(false)
  for (const term of terms) {
    for (let at = folded.indexOf(term); at !== -1; at = folded.indexOf(term, at + term.length)) {
      for (let i = origin[at]; i < origin[at + term.length]; i++) marks[i] = true
    }
  }

  const parts = []
  for (let i = 0; i < source.length; i++) {
    const last = parts.at(-1)
    if (last && last.match === marks[i]) last.text += source[i]
    else parts.push({ text: source[i], match: marks[i] })
  }
  return parts
}
