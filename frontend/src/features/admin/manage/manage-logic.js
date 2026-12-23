import { resourceByKey } from '../content/resources.js'

/**
 * Écrans de gestion (M7 PR D) : règles de confort alignées sur les DTO de
 * l'API, qui revalide tout. Rôles : matrice-permissions.md (messages,
 * utilisateurs, journal, paramètres : Administrateur ; traductions
 * manquantes : tous les rôles).
 */

export const MANAGE_PAGE_SIZE = 20
export const ADMIN_ROLES = ['admin', 'editor', 'translator']
export const LOCALES = ['ht', 'fr', 'es', 'en']

export const CONTACT_STATUSES = ['new', 'in_progress', 'handled', 'archived']
export const NOTES_MAX = 2000
export const DISPLAY_NAME_MAX = 120

/** Ressources des traductions manquantes (fonction SQL 0009) → contenus de l'éditeur. */
export const GAP_RESOURCES = {
  pages: 'pages',
  about_values: 'values',
  about_governance: 'governance',
  navigation: 'navigation',
  expertise: 'expertise',
  services: 'services',
  publications: 'publications',
  news: 'news',
  partnership_types: 'partnershipTypes',
  partnership_axes: 'partnershipAxes',
  founder: 'founder',
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isUuid = (value) => typeof value === 'string' && UUID_PATTERN.test(value)

/** Contenu signalé incomplet → lien vers son éditeur (null si inconnu). */
export function gapLink(gap) {
  const resource = resourceByKey(GAP_RESOURCES[gap?.resource])
  if (!resource) return null
  if (resource.mode === 'single') return `/admin/${resource.path}`
  return isUuid(gap.id) ? `/admin/${resource.path}/${gap.id}` : null
}

/**
 * Adresse saisie par un visiteur : lien mailto seulement si elle passe un
 * contrôle strict (aucun caractère qui modifierait l'URL), sinon null et
 * l'adresse s'affiche en texte (CLAUDE.md règle 5).
 */
const STRICT_EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,63}$/

export function safeMailto(email) {
  if (typeof email !== 'string' || email.length > 254 || !STRICT_EMAIL.test(email)) return null
  return `mailto:${email}`
}

export const isEmail = (value) => typeof value === 'string' && value.length <= 254 && STRICT_EMAIL.test(value.trim())

/** Page lue dans l'URL (1 à 10000). */
export function readPage(searchParams) {
  const page = Number(searchParams.get('page') ?? '1')
  return Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1
}

export function readMessageParams(searchParams) {
  const status = searchParams.get('status')
  return { page: readPage(searchParams), status: CONTACT_STATUSES.includes(status) ? status : '' }
}

/** Statuts d'un abonné à l'infolettre (CHECK de 0013, M8). */
export const SUBSCRIBER_STATUSES = ['pending', 'confirmed', 'unsubscribed']

export function readNewsletterParams(searchParams) {
  const status = searchParams.get('status')
  const q = (searchParams.get('q') ?? '').trim().slice(0, 100)
  return { page: readPage(searchParams), status: SUBSCRIBER_STATUSES.includes(status) ? status : '', q }
}

export function readUserParams(searchParams) {
  const q = (searchParams.get('q') ?? '').trim().slice(0, 100)
  return { page: readPage(searchParams), q }
}

export function readGapParams(searchParams) {
  const resource = searchParams.get('resource')
  return { page: readPage(searchParams), resource: GAP_RESOURCES[resource] ? resource : '' }
}

const ACTION_PATTERN = /^[a-z_]+(\.[a-z_]+)*$/
const RESOURCE_PATTERN = /^[a-z_]+$/
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** Filtres du journal (mêmes règles que AuditLogsQueryDto) ; une valeur invalide est ignorée. */
export function readAuditParams(searchParams) {
  const value = (name) => (searchParams.get(name) ?? '').trim()
  const action = value('action')
  const resource = value('resource')
  const actorId = value('actorId')
  const day = (name) => {
    const raw = value(name)
    return DAY_PATTERN.test(raw) && !Number.isNaN(Date.parse(`${raw}T00:00:00Z`)) ? raw : ''
  }
  return {
    page: readPage(searchParams),
    action: action.length <= 80 && ACTION_PATTERN.test(action) ? action : '',
    resource: resource.length <= 80 && RESOURCE_PATTERN.test(resource) ? resource : '',
    actorId: isUuid(actorId) ? actorId : '',
    from: day('from'),
    to: day('to'),
  }
}

/**
 * Jour (AAAA-MM-JJ, heure du navigateur) → borne ISO avec fuseau pour l'API :
 * début du jour pour `from`, fin du jour pour `to`.
 */
export function dayToIso(day, end = false) {
  if (!DAY_PATTERN.test(day ?? '')) return undefined
  const time = new Date(`${day}T${end ? '23:59:59.999' : '00:00:00'}`).getTime()
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
}

export function auditApiParams(params) {
  const out = { page: params.page, limit: MANAGE_PAGE_SIZE }
  if (params.action) out.action = params.action
  if (params.resource) out.resource = params.resource
  if (params.actorId) out.actorId = params.actorId
  const from = dayToIso(params.from)
  const to = dayToIso(params.to, true)
  if (from) out.from = from
  if (to) out.to = to
  return out
}

/** URLSearchParams sans les valeurs vides ni la page 1. */
export function toSearch(params) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (key === 'page' ? value > 1 : value) search.set(key, String(value))
  }
  return search
}

/** Détails d'une entrée du journal → paires [clé, texte] (affichées en texte brut). */
export function metadataEntries(metadata) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return []
  return Object.entries(metadata)
    .slice(0, 20)
    .map(([key, value]) => {
      const text = typeof value === 'string' ? value : JSON.stringify(value)
      return [key.slice(0, 60), String(text ?? '').slice(0, 300)]
    })
}

// ---------------------------------------------------------------------------
// Utilisateurs
// ---------------------------------------------------------------------------

/** Erreurs d'une invitation : { champ: clé validation.* }. */
export function inviteErrors(form) {
  const errors = {}
  if (!isEmail(form.email ?? '')) errors.email = 'email'
  if (!ADMIN_ROLES.includes(form.role)) errors.role = 'required'
  if ((form.displayName ?? '').trim().length > DISPLAY_NAME_MAX) errors.displayName = 'tooLong'
  return errors
}

export function invitePayload(form) {
  const body = { email: form.email.trim().toLowerCase(), role: form.role }
  const name = (form.displayName ?? '').trim()
  if (name) body.displayName = name
  return body
}

/**
 * Modification d'un compte : champs changés seulement. Pour son propre
 * compte, ni rôle ni activation (l'API refuse aussi, 403).
 */
export function userPayload(form, user) {
  const body = {}
  if (!user.isSelf && form.role !== user.role) body.role = form.role
  if (!user.isSelf && form.isActive !== user.isActive) body.isActive = form.isActive
  const name = (form.displayName ?? '').trim() || null
  if (name !== (user.displayName ?? null)) body.displayName = name
  return body
}

// ---------------------------------------------------------------------------
// Paramètres
// ---------------------------------------------------------------------------

export const SOCIAL_NETWORKS = ['facebook', 'instagram', 'x', 'tiktok', 'linkedin']
export const PHONE_PATTERN = /^\+?[0-9 ().-]{6,30}$/
export const MAX_PHONES = 5
const HTTPS_PATTERN = /^https:\/\/[^\s/?#]+\.[^\s]+$/

const splitPhones = (raw) =>
  String(raw ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

export function settingsForm(settings) {
  return {
    siteName: settings?.siteName ?? '',
    defaultLocale: settings?.defaultLocale ?? 'fr',
    email: settings?.email ?? '',
    phones: (settings?.phones ?? []).join('\n'),
  }
}

export function settingsErrors(form) {
  const errors = {}
  const name = form.siteName.trim()
  if (!name) errors.siteName = 'required'
  else if (name.length > 120) errors.siteName = 'tooLong'
  if (!LOCALES.includes(form.defaultLocale)) errors.defaultLocale = 'required'
  if (!isEmail(form.email)) errors.email = 'email'
  const phones = splitPhones(form.phones)
  if (phones.length > MAX_PHONES) errors.phones = 'tooManyItems'
  else if (phones.some((phone) => !PHONE_PATTERN.test(phone))) errors.phones = 'phone'
  return errors
}

/** Champs modifiés seulement. */
export function settingsPayload(form, settings) {
  const body = {}
  const name = form.siteName.trim()
  if (name !== settings.siteName) body.siteName = name
  if (form.defaultLocale !== settings.defaultLocale) body.defaultLocale = form.defaultLocale
  const email = form.email.trim().toLowerCase()
  if (email !== settings.email) body.email = email
  const phones = splitPhones(form.phones)
  if (JSON.stringify(phones) !== JSON.stringify(settings.phones ?? [])) body.phones = phones
  return body
}

export function socialForm(link) {
  return { url: link?.url ?? '', sortOrder: String(link?.sortOrder ?? 0), visible: link?.visible === true }
}

export function socialErrors(form) {
  const errors = {}
  const url = form.url.trim()
  if (url && (url.length > 500 || !HTTPS_PATTERN.test(url))) errors.url = 'https'
  const order = Number(form.sortOrder)
  if (!Number.isInteger(order) || order < 0 || order > 100) errors.sortOrder = 'range'
  return errors
}

/** Champs modifiés ; URL vidée → null (le lien est retiré). */
export function socialPayload(form, link) {
  const body = {}
  const url = form.url.trim() || null
  if (url !== (link.url ?? null)) body.url = url
  const order = Number(form.sortOrder)
  if (order !== link.sortOrder) body.sortOrder = order
  if (form.visible !== link.visible) body.visible = form.visible
  return body
}
