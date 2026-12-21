import { PUBLICATION_TYPES } from '../../services/api/content.js'

/** Cartes par page du catalogue (maquette : 6). */
export const PAGE_SIZE = 6
const MAX_QUERY = 100
const MAX_PAGE = 1000

/**
 * Filtres du catalogue lus dans l'URL (?category=&year=&q=&page=), pour un
 * lien partageable. Une valeur invalide est ignorée plutôt qu'envoyée à
 * l'API (qui la refuserait) : le visiteur voit le catalogue sans ce filtre.
 */
export function readFilters(searchParams) {
  const category = searchParams.get('category')
  const year = Number(searchParams.get('year'))
  const page = Number(searchParams.get('page'))
  const q = (searchParams.get('q') ?? '').trim().slice(0, MAX_QUERY)
  return {
    category: PUBLICATION_TYPES.includes(category) ? category : null,
    year: Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : null,
    q,
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  }
}

/** Chaîne de requête d'un état des filtres (valeurs par défaut omises). */
export function filtersToSearch({ category, year, q, page }) {
  const params = new URLSearchParams()
  if (category) params.set('category', category)
  if (year) params.set('year', String(year))
  if (q) params.set('q', q)
  if (page && page > 1) params.set('page', String(page))
  const search = params.toString()
  return search ? `?${search}` : ''
}

export const hasActiveFilters = ({ category, year, q }) => Boolean(category || year || q)

/** Numéros affichés : tous jusqu'à 7 pages, sinon 1 … autour de la page … dernière. */
export function pageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = new Set([1, total, current - 1, current, current + 1])
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? ['…', p] : [p]))
}
