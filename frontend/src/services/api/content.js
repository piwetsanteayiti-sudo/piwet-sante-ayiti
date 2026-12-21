import { apiClient } from './client.js'

/**
 * Lecture des contenus du socle. Les réponses sont vérifiées avant d'être
 * transmises aux composants : une réponse inattendue (page HTML renvoyée par
 * un proxy ou un hébergeur mal configuré, API d'une autre version…) lève une
 * erreur, et les composants gardent leur version statique au lieu de planter.
 */

export class InvalidApiResponseError extends Error {
  constructor(endpoint) {
    super(`Réponse inattendue de l'API (${endpoint})`)
    this.name = 'InvalidApiResponseError'
  }
}

export class ApiNotConfiguredError extends Error {
  constructor() {
    super("URL de l'API non configurée (VITE_API_URL)")
    this.name = 'ApiNotConfiguredError'
  }
}

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const isString = (value) => typeof value === 'string'

async function getJson(endpoint, params, signal) {
  // Sans URL d'API, axios appellerait le serveur du site lui-même, qui répond
  // par une page HTML : inutile d'envoyer la requête.
  if (!apiClient.defaults.baseURL) throw new ApiNotConfiguredError()
  const { data } = await apiClient.get(endpoint, { params, signal })
  return data
}

/** Réseaux sociaux : seuls les éléments bien formés sont gardés. */
function parseSocialLinks(value) {
  if (!Array.isArray(value)) return []
  return value.filter((link) => isPlainObject(link) && isString(link.network) && isString(link.url))
}

export function parseSiteSettings(data) {
  if (!isPlainObject(data)) throw new InvalidApiResponseError('/site-settings')
  return {
    siteName: isString(data.siteName) ? data.siteName : null,
    defaultLocale: isString(data.defaultLocale) ? data.defaultLocale : null,
    email: isString(data.email) ? data.email : null,
    phones: Array.isArray(data.phones) ? data.phones.filter(isString) : null,
    socialLinks: parseSocialLinks(data.socialLinks),
  }
}

function parseNavigationItems(items) {
  return items
    .filter((item) => isPlainObject(item) && isString(item.label))
    .map((item) => ({
      route: isString(item.route) ? item.route : null,
      label: item.label,
      locale: isString(item.locale) ? item.locale : null,
      fallback: item.fallback === true,
      children: Array.isArray(item.children) ? parseNavigationItems(item.children) : [],
    }))
}

export function parseNavigation(data) {
  if (!Array.isArray(data)) throw new InvalidApiResponseError('/navigation')
  return parseNavigationItems(data)
}

/** GET /site-settings?locale= : coordonnées et réseaux sociaux visibles. */
export async function fetchSiteSettings(locale, { signal } = {}) {
  return parseSiteSettings(await getJson('/site-settings', { locale }, signal))
}

/** GET /navigation?locale= : menu publié, libellés localisés (avec repli signalé). */
export async function fetchNavigation(locale, { signal } = {}) {
  return parseNavigation(await getJson('/navigation', { locale }, signal))
}
