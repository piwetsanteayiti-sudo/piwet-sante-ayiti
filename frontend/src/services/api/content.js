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
    newsletterEnabled: data.newsletterEnabled === true,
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

// -----------------------------------------------------------------------------
// Module M3 : publications
// -----------------------------------------------------------------------------

/** Catégories (liste fermée de publications.type, migration 0006). */
export const PUBLICATION_TYPES = ['scientific-article', 'technical-report', 'study', 'policy-brief', 'guide-tool']

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/
const isCount = (value) => Number.isInteger(value) && value >= 0

/**
 * URL d'un fichier publié (Supabase Storage). Seules les URL https sont
 * gardées (CLAUDE.md règle 5) ; en développement, un Supabase local en
 * http://localhost ou http://127.0.0.1 est aussi accepté.
 */
export function safeFileUrl(value) {
  if (!isString(value)) return null
  let url
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol === 'https:') return url.href
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
  return local && import.meta.env?.DEV ? url.href : null
}

function parseCover(value) {
  const url = isPlainObject(value) ? safeFileUrl(value.url) : null
  return url ? { url, alt: optionalString(value.alt) } : null
}

function parsePdf(value) {
  const url = isPlainObject(value) ? safeFileUrl(value.url) : null
  return url ? { url, sizeBytes: isCount(value.sizeBytes) ? value.sizeBytes : null } : null
}

function parsePublicationSummary(data) {
  if (!isPlainObject(data) || !isString(data.slug) || !isString(data.title)) {
    throw new InvalidApiResponseError('/publications')
  }
  return {
    slug: data.slug,
    type: PUBLICATION_TYPES.includes(data.type) ? data.type : null,
    publicationDate: isString(data.publicationDate) && DATE_PATTERN.test(data.publicationDate) ? data.publicationDate : null,
    authors: optionalString(data.authors),
    title: data.title,
    summary: optionalString(data.summary),
    cover: parseCover(data.cover),
    pdf: parsePdf(data.pdf),
    ...parseLocalized(data),
  }
}

export function parsePublication(data) {
  const summary = parsePublicationSummary(data)
  const doi = optionalString(data.doi)
  return {
    ...summary,
    description: optionalString(data.description),
    keywords: Array.isArray(data.keywords) ? data.keywords.filter(isString) : [],
    doi: doi && DOI_PATTERN.test(doi) ? doi : null,
    license: optionalString(data.license),
    seoTitle: optionalString(data.seoTitle),
    seoDescription: optionalString(data.seoDescription),
  }
}

function parseFacets(value) {
  const facets = isPlainObject(value) ? value : {}
  const counts = (list, accept) =>
    Array.isArray(list) ? list.filter((f) => isPlainObject(f) && accept(f.value) && isCount(f.total)) : []
  const categories = counts(facets.categories, (v) => PUBLICATION_TYPES.includes(v))
  return {
    categories: categories.map(({ value, total }) => ({ value, total })),
    years: counts(facets.years, Number.isInteger).map(({ value, total }) => ({ value, total })),
    total: isCount(facets.total) ? facets.total : 0,
  }
}

export function parsePublicationsPage(data) {
  if (!isPlainObject(data) || !Array.isArray(data.data) || !isPlainObject(data.meta)) {
    throw new InvalidApiResponseError('/publications')
  }
  const { page, limit, total, totalPages } = data.meta
  if (![page, limit, total, totalPages].every(isCount)) throw new InvalidApiResponseError('/publications')
  return {
    items: parseList(data.data, parsePublicationSummary),
    meta: { page, limit, total, totalPages },
    facets: parseFacets(data.facets),
  }
}

/**
 * GET /publications : catalogue filtré et paginé. Les filtres absents ou
 * vides ne sont pas envoyés (l'API refuse tout paramètre invalide).
 */
export async function fetchPublications({ locale, category, year, q, page, limit } = {}, { signal } = {}) {
  const params = { locale }
  if (category) params.category = category
  if (year) params.year = year
  if (q) params.q = q
  if (page && page > 1) params.page = page
  if (limit) params.limit = limit
  return parsePublicationsPage(await getContent('/publications', params, signal))
}

/** GET /publications/:slug?locale= : fiche ; ContentNotFoundError si 404. */
export async function fetchPublication(slug, locale, { signal } = {}) {
  return parsePublication(await getContent(`/publications/${encodeURIComponent(slug)}`, { locale }, signal))
}

// -----------------------------------------------------------------------------
// Module M4 : actualités
// -----------------------------------------------------------------------------

/** Date-heure ISO 8601 renvoyée par l'API (published_at). */
const DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/
const NEWS_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

function parseNewsSummary(data) {
  if (
    !isPlainObject(data) ||
    !isString(data.slug) ||
    !NEWS_SLUG_PATTERN.test(data.slug) ||
    !isString(data.title) ||
    !isString(data.publishedAt) ||
    !DATETIME_PATTERN.test(data.publishedAt)
  ) {
    throw new InvalidApiResponseError('/news')
  }
  return {
    slug: data.slug,
    publishedAt: data.publishedAt,
    title: data.title,
    summary: optionalString(data.summary),
    cover: parseCover(data.cover),
    ...parseLocalized(data),
  }
}

export function parseNews(data) {
  return {
    ...parseNewsSummary(data),
    body: optionalString(data.body),
    seoTitle: optionalString(data.seoTitle),
    seoDescription: optionalString(data.seoDescription),
  }
}

export function parseNewsPage(data) {
  if (!isPlainObject(data) || !Array.isArray(data.data) || !isPlainObject(data.meta)) {
    throw new InvalidApiResponseError('/news')
  }
  const { page, limit, total, totalPages } = data.meta
  if (![page, limit, total, totalPages].every(isCount)) throw new InvalidApiResponseError('/news')
  return { items: parseList(data.data, parseNewsSummary), meta: { page, limit, total, totalPages } }
}

/** GET /news?locale&page&limit : actualités publiées, de la plus récente à la plus ancienne. */
export async function fetchNewsList({ locale, page, limit } = {}, { signal } = {}) {
  const params = { locale }
  if (page && page > 1) params.page = page
  if (limit) params.limit = limit
  return parseNewsPage(await getContent('/news', params, signal))
}

/** GET /news/:slug?locale= : fiche ; ContentNotFoundError si 404. */
export async function fetchNews(slug, locale, { signal } = {}) {
  return parseNews(await getContent(`/news/${encodeURIComponent(slug)}`, { locale }, signal))
}

// -----------------------------------------------------------------------------
// Module M5 : partenariats et formulaire de contact
// -----------------------------------------------------------------------------

/** Type de partenaire ou axe : libellé `name` ou `title` ramené à `label`. */
function parsePartnershipEntry(data, labelField) {
  if (!isPlainObject(data) || !isString(data.slug) || !isString(data[labelField])) {
    throw new InvalidApiResponseError('/partnerships')
  }
  return {
    slug: data.slug,
    icon: optionalString(data.icon),
    label: data[labelField],
    description: optionalString(data.description),
    ...parseLocalized(data),
  }
}

export function parsePartnerships(data) {
  if (!isPlainObject(data) || !Array.isArray(data.types) || !Array.isArray(data.axes)) {
    throw new InvalidApiResponseError('/partnerships')
  }
  return {
    types: parseList(data.types, (item) => parsePartnershipEntry(item, 'name')),
    axes: parseList(data.axes, (item) => parsePartnershipEntry(item, 'title')),
  }
}

/** GET /partnerships?locale= : types de partenaires et axes de collaboration publiés. */
export async function fetchPartnerships(locale, { signal } = {}) {
  return parsePartnerships(await getContent('/partnerships', { locale }, signal))
}

/** Objets du formulaire (liste fermée, migration 0007). */
export const CONTACT_SUBJECTS = ['general', 'partnership', 'technical-assistance', 'other']

/** Bornes du formulaire, identiques au DTO de l'API (cahier § 9.3). */
export const CONTACT_LIMITS = {
  fullName: { min: 2, max: 150 },
  email: { max: 254 },
  organization: { min: 2, max: 200 },
  message: { min: 20, max: 3000 },
}

const REFERENCE_PATTERN = /^C-[0-9A-F]{8}$/

/** Envoi refusé par l'API (400) : un champ n'a pas passé la validation. */
export class ContactRejectedError extends Error {
  constructor() {
    super('Message refusé par l’API')
    this.name = 'ContactRejectedError'
  }
}

/** Trop d'envois depuis cette adresse (429). */
export class ContactRateLimitError extends Error {
  constructor() {
    super('Trop d’envois, réessayer plus tard')
    this.name = 'ContactRateLimitError'
  }
}

/**
 * POST /contact. Le champ piège `website` est toujours envoyé (vide pour une
 * personne). Renvoie la référence courte à afficher. Erreurs : 400 →
 * ContactRejectedError, 429 → ContactRateLimitError, autres → erreur réseau
 * ou serveur (le formulaire garde la saisie).
 */
export async function sendContactMessage({ fullName, email, organization, subject, message, locale, website = '' }) {
  if (!apiClient.defaults.baseURL) throw new ApiNotConfiguredError()
  const body = { fullName, email, organization, subject, message, locale }
  if (website) body.website = website
  let data
  try {
    ;({ data } = await apiClient.post('/contact', body, { headers: { 'Content-Type': 'application/json' } }))
  } catch (error) {
    if (error?.response?.status === 400) throw new ContactRejectedError()
    if (error?.response?.status === 429) throw new ContactRateLimitError()
    throw error
  }
  if (!isPlainObject(data) || !isString(data.reference) || !REFERENCE_PATTERN.test(data.reference)) {
    throw new InvalidApiResponseError('/contact')
  }
  return { reference: data.reference }
}

// -----------------------------------------------------------------------------
// Module M6 : recherche globale
// -----------------------------------------------------------------------------

/** Types de contenus de la recherche globale, dans l'ordre des onglets. */
export const SEARCH_TYPES = ['page', 'expertise', 'service', 'publication', 'news']
const SEARCH_PAGE_TYPES = ['home', 'about', 'about_section']
const SEARCH_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

function parseSearchResult(data) {
  if (
    !isPlainObject(data) ||
    !SEARCH_TYPES.includes(data.type) ||
    !isString(data.slug) ||
    !SEARCH_SLUG.test(data.slug) ||
    !isString(data.title)
  ) {
    throw new InvalidApiResponseError('/search')
  }
  const pageType = SEARCH_PAGE_TYPES.includes(data.pageType) ? data.pageType : null
  if (data.type === 'page' && !pageType) throw new InvalidApiResponseError('/search')
  return {
    type: data.type,
    slug: data.slug,
    pageType,
    title: data.title,
    excerpt: isString(data.excerpt) ? data.excerpt : '',
    ...parseLocalized(data),
  }
}

export function parseSearchPage(data) {
  if (!isPlainObject(data) || !Array.isArray(data.data) || !isPlainObject(data.meta)) {
    throw new InvalidApiResponseError('/search')
  }
  const { page, limit, total, totalPages } = data.meta
  if (![page, limit, total, totalPages].every(isCount)) throw new InvalidApiResponseError('/search')
  const rawCounts = isPlainObject(data.counts) ? data.counts : {}
  const counts = Object.fromEntries(SEARCH_TYPES.map((type) => [type, isCount(rawCounts[type]) ? rawCounts[type] : 0]))
  return { items: parseList(data.data, parseSearchResult), meta: { page, limit, total, totalPages }, counts }
}

/**
 * GET /search?q&locale&type&page&limit : contenus publiés correspondant à la
 * saisie (limite de débit côté API : 30 recherches par minute).
 */
export async function fetchSearch({ q, locale, type, page, limit } = {}, { signal } = {}) {
  const params = { q, locale }
  if (type) params.type = type
  if (page && page > 1) params.page = page
  if (limit) params.limit = limit
  return parseSearchPage(await getJson('/search', params, signal))
}
