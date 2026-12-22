import { CONTENT_STATUSES } from './resources.js'

/** Lignes par page des listes d'administration (l'API plafonne à 50). */
export const ADMIN_PAGE_SIZE = 20
const MAX_PAGE = 10000

/**
 * Paramètres de liste lus dans l'URL (?page=&q=&status=&sort=&order=) et
 * ramenés aux valeurs permises ; une valeur invalide est ignorée.
 */
export function readListParams(searchParams, resource) {
  const page = Number(searchParams.get('page'))
  const q = (searchParams.get('q') ?? '').trim().slice(0, 100)
  const status = searchParams.get('status')
  const sort = searchParams.get('sort')
  const order = searchParams.get('order')
  return {
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
    q,
    status: CONTENT_STATUSES.includes(status) ? status : '',
    sort: resource.sortable?.includes(sort) ? sort : '',
    order: order === 'asc' || order === 'desc' ? order : '',
  }
}

/** Paramètres de l'appel à l'API : seulement ceux qui sont renseignés. */
export function apiListParams(params) {
  return {
    page: params.page,
    limit: ADMIN_PAGE_SIZE,
    ...(params.q && { q: params.q }),
    ...(params.status && { status: params.status }),
    ...(params.sort && { sort: params.sort, order: params.order || 'asc' }),
  }
}

/** Paramètres d'URL (valeurs vides retirées, page 1 omise). */
export function toSearchParams(params) {
  const search = new URLSearchParams()
  if (params.page > 1) search.set('page', String(params.page))
  for (const key of ['q', 'status', 'sort', 'order']) if (params[key]) search.set(key, params[key])
  return search
}

const SORT_FIELDS = { sort_order: 'sortOrder', updated_at: 'updatedAt', created_at: 'createdAt', published_at: 'publishedAt' }

/**
 * Liste non paginée par l'API (vue « À propos ») : mêmes filtres, tri et
 * pagination, appliqués dans le navigateur.
 */
export function paginateLocally(items, params, idField) {
  const q = params.q.toLowerCase()
  let rows = items.filter(
    (item) =>
      (!params.status || item.status === params.status) &&
      (!q || String(item[idField] ?? '').toLowerCase().includes(q)),
  )
  const field = SORT_FIELDS[params.sort || 'sort_order'] ?? 'sortOrder'
  const direction = params.order === 'desc' ? -1 : 1
  rows = [...rows].sort((a, b) => {
    const x = a[field] ?? ''
    const y = b[field] ?? ''
    return (x < y ? -1 : x > y ? 1 : String(a.id).localeCompare(String(b.id))) * direction
  })
  const total = rows.length
  const from = (params.page - 1) * ADMIN_PAGE_SIZE
  return {
    data: rows.slice(from, from + ADMIN_PAGE_SIZE),
    meta: { page: params.page, limit: ADMIN_PAGE_SIZE, total, totalPages: Math.ceil(total / ADMIN_PAGE_SIZE) },
  }
}

/** Date et heure en fuseau d'Haïti (format numérique, identique en FR et HT). */
export function formatAdminDate(iso) {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return '—'
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'America/Port-au-Prince',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(time)
}
