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

// -----------------------------------------------------------------------------
// Module M1 Institution : pages, À propos, fondateur
// -----------------------------------------------------------------------------

/** Contenu absent ou non publié (réponse 404 de l'API). */
export class ContentNotFoundError extends Error {
  constructor(endpoint) {
    super(`Contenu introuvable (${endpoint})`)
    this.name = 'ContentNotFoundError'
  }
}

const LOCALE_CODES = ['ht', 'fr', 'es', 'en']
const optionalString = (value) => (isString(value) ? value : null)

/** Langue effective d'un texte et indicateur de repli (traduction manquante). */
function parseLocalized(data) {
  return {
    locale: LOCALE_CODES.includes(data.locale) ? data.locale : null,
    fallback: data.fallback === true,
  }
}

async function getContent(endpoint, params, signal) {
  try {
    return await getJson(endpoint, params, signal)
  } catch (error) {
    if (error?.response?.status === 404) throw new ContentNotFoundError(endpoint)
    throw error
  }
}

export function parsePage(data) {
  if (!isPlainObject(data) || !isString(data.slug) || !isString(data.title)) {
    throw new InvalidApiResponseError('/pages')
  }
  return {
    slug: data.slug,
    type: optionalString(data.type),
    title: data.title,
    summary: optionalString(data.summary),
    body: optionalString(data.body),
    seoTitle: optionalString(data.seoTitle),
    seoDescription: optionalString(data.seoDescription),
    ...parseLocalized(data),
  }
}

/** Liste dont les éléments mal formés sont écartés (sans faire échouer la page). */
function parseList(value, parseItem) {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    try {
      return [parseItem(item)]
    } catch {
      return []
    }
  })
}

function parseValue(data) {
  if (!isPlainObject(data) || !isString(data.code) || !isString(data.label)) {
    throw new InvalidApiResponseError('/about')
  }
  return {
    code: data.code,
    icon: optionalString(data.icon),
    label: data.label,
    description: optionalString(data.description),
    ...parseLocalized(data),
  }
}

function parseGovernanceNode(data) {
  if (!isPlainObject(data) || !isString(data.code) || !isString(data.name)) {
    throw new InvalidApiResponseError('/about')
  }
  return {
    code: data.code,
    name: data.name,
    role: optionalString(data.role),
    description: optionalString(data.description),
    children: parseList(data.children, parseGovernanceNode),
    ...parseLocalized(data),
  }
}

export function parseAbout(data) {
  if (!isPlainObject(data)) throw new InvalidApiResponseError('/about')
  let intro = null
  try {
    intro = data.intro ? parsePage(data.intro) : null
  } catch {
    intro = null
  }
  return {
    intro,
    sections: parseList(data.sections, parsePage),
    values: parseList(data.values, parseValue),
    governance: parseList(data.governance, parseGovernanceNode),
  }
}

export function parseFounder(data) {
  if (!isPlainObject(data) || !isString(data.fullName) || !isString(data.role)) {
    throw new InvalidApiResponseError('/founder')
  }
  const profileUrl = optionalString(data.profileUrl)
  return {
    fullName: data.fullName,
    role: data.role,
    education: Array.isArray(data.education) ? data.education.filter(isString) : [],
    shortBio: optionalString(data.shortBio),
    biography: optionalString(data.biography),
    // Lien externe : https uniquement (CLAUDE.md règle 5).
    profileUrl: profileUrl?.startsWith('https://') ? profileUrl : null,
    ...parseLocalized(data),
  }
}

/** GET /pages/:slug?locale= : page publiée ; ContentNotFoundError si 404. */
export async function fetchPage(slug, locale, { signal } = {}) {
  return parsePage(await getContent(`/pages/${encodeURIComponent(slug)}`, { locale }, signal))
}

/** GET /about?locale= : introduction, sections, valeurs et gouvernance publiées. */
export async function fetchAbout(locale, { signal } = {}) {
  return parseAbout(await getContent('/about', { locale }, signal))
}

/** GET /founder?locale= : profil publié ; ContentNotFoundError tant qu'il n'est pas validé. */
export async function fetchFounder(locale, { signal } = {}) {
  return parseFounder(await getContent('/founder', { locale }, signal))
}

// -----------------------------------------------------------------------------
// Module M2 : domaines d'expertise et services (catalogues)
// -----------------------------------------------------------------------------

/**
 * Élément de catalogue. Le libellé s'appelle `name` (domaines) ou `title`
 * (services) dans l'API ; il est ramené à `label` pour des cartes communes.
 */
function parseCatalogItem(data, labelField, endpoint) {
  if (!isPlainObject(data) || !isString(data.slug) || !isString(data[labelField])) {
    throw new InvalidApiResponseError(endpoint)
  }
  return {
    slug: data.slug,
    icon: optionalString(data.icon),
    label: data[labelField],
    shortDescription: optionalString(data.shortDescription),
    ...parseLocalized(data),
  }
}

function parseCatalogDetail(data, labelField, endpoint) {
  return {
    ...parseCatalogItem(data, labelField, endpoint),
    description: optionalString(data.description),
    seoTitle: optionalString(data.seoTitle),
    seoDescription: optionalString(data.seoDescription),
  }
}

/** Liste de catalogue : un tableau est exigé ; les éléments mal formés sont écartés. */
export function parseCatalogList(data, labelField, endpoint) {
  if (!Array.isArray(data)) throw new InvalidApiResponseError(endpoint)
  return parseList(data, (item) => parseCatalogItem(item, labelField, endpoint))
}

/** GET /expertise?locale= : domaines publiés, dans l'ordre éditorial. */
export async function fetchExpertiseList(locale, { signal } = {}) {
  return parseCatalogList(await getContent('/expertise', { locale }, signal), 'name', '/expertise')
}

/** GET /expertise/:slug?locale= : fiche ; ContentNotFoundError si 404. */
export async function fetchExpertise(slug, locale, { signal } = {}) {
  const endpoint = `/expertise/${encodeURIComponent(slug)}`
  return parseCatalogDetail(await getContent(endpoint, { locale }, signal), 'name', '/expertise')
}

/** GET /services?locale= : services publiés, dans l'ordre éditorial. */
export async function fetchServiceList(locale, { signal } = {}) {
  return parseCatalogList(await getContent('/services', { locale }, signal), 'title', '/services')
}

/** GET /services/:slug?locale= : fiche ; ContentNotFoundError si 404. */
export async function fetchService(slug, locale, { signal } = {}) {
  const endpoint = `/services/${encodeURIComponent(slug)}`
  return parseCatalogDetail(await getContent(endpoint, { locale }, signal), 'title', '/services')
}
