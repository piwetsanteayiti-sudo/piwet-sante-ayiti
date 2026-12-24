import axios from 'axios'

/**
 * Client HTTP de l'API d'administration (/api/v1/admin/*).
 *
 * Distinct du client public (client.js) : seul celui-ci porte l'en-tête
 * `Authorization: Bearer <jeton Supabase>`, jamais les appels publics. Aucun
 * cookie (withCredentials: false) : pas de CSRF [M09].
 *
 * Le jeton est fourni par la session admin (setAdminTokenProvider) ; une
 * réponse 401 (jeton expiré ou révoqué, compte désactivé) est signalée à la
 * session (setUnauthorizedHandler), qui déconnecte. Le rôle n'est jamais
 * envoyé par le navigateur : l'API le relit en base à chaque requête.
 */
export const adminClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 15000,
  withCredentials: false,
  headers: { Accept: 'application/json' },
})

let tokenProvider = async () => null
let unauthorizedHandler = () => {}

/** provider() → Promise<string | null> : jeton d'accès courant. */
export function setAdminTokenProvider(provider) {
  tokenProvider = provider ?? (async () => null)
}

/** handler() : appelé à chaque réponse 401 de l'API d'administration. */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler ?? (() => {})
}

/** Erreur 401 : la session n'est plus acceptée par l'API. */
export class AdminUnauthorizedError extends Error {
  constructor() {
    super('Session refusée')
    this.name = 'AdminUnauthorizedError'
  }
}

/** Erreur 403 « Double authentification requise » ou rôle non autorisé. */
export class AdminForbiddenError extends Error {
  constructor(mfa) {
    super(mfa ? 'Double authentification requise' : 'Accès refusé')
    this.name = 'AdminForbiddenError'
    this.mfa = mfa
  }
}

adminClient.interceptors.request.use(async (config) => {
  const token = await tokenProvider()
  // Sans jeton, la requête part sans en-tête : l'API répondra 401.
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

adminClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    if (status === 401) {
      unauthorizedHandler()
      return Promise.reject(new AdminUnauthorizedError())
    }
    if (status === 403) {
      const message = error.response.data?.message
      return Promise.reject(new AdminForbiddenError(message === 'Double authentification requise'))
    }
    return Promise.reject(error)
  },
)

const ROLES = ['admin', 'editor', 'translator']
const AAL = ['aal1', 'aal2']

/**
 * GET /admin/me : profil de l'utilisateur connecté. La réponse est vérifiée
 * avant usage (rôle connu, niveau d'authentification connu).
 */
export async function fetchAdminMe({ signal } = {}) {
  const { data } = await adminClient.get('/admin/me', { signal })
  if (!data || !ROLES.includes(data.role) || !AAL.includes(data.aal)) {
    throw new Error('Réponse inattendue')
  }
  return {
    id: String(data.id),
    role: data.role,
    displayName: typeof data.displayName === 'string' ? data.displayName : null,
    aal: data.aal,
    mfaRequired: data.mfaRequired === true,
  }
}

/** GET /admin/dashboard : nombres par ressource et par statut (§ 11.1). */
export async function fetchAdminDashboard({ signal } = {}) {
  const { data } = await adminClient.get('/admin/dashboard', { signal })
  return data
}

// -----------------------------------------------------------------------------
// Contenus éditoriaux (M7, PR C1). `resource` : descripteur de
// features/admin/content/resources.js (chemins d'API fixes, jamais saisis).
// -----------------------------------------------------------------------------

const encodeId = (id) => encodeURIComponent(String(id))

/** Liste paginée : { data, meta }. Paramètres déjà validés par l'appelant. */
export async function listAdminContent(resource, params, { signal } = {}) {
  const { data } = await adminClient.get(resource.api, { params, signal })
  return data
}

/** Vue d'ensemble « À propos » : { values, governance } (non paginée). */
export async function fetchAdminOverview(resource, { signal } = {}) {
  const { data } = await adminClient.get(resource.listApi, { signal })
  return data
}

function itemPath(resource, id) {
  return resource.mode === 'single' ? resource.api : `${resource.api}/${encodeId(id)}`
}

export async function fetchAdminContent(resource, id, { signal } = {}) {
  const { data } = await adminClient.get(itemPath(resource, id), { signal })
  return data
}

export async function createAdminContent(resource, body) {
  const { data } = await adminClient.post(resource.api, body)
  return data
}

export async function updateAdminContent(resource, id, body) {
  const { data } = await adminClient.patch(itemPath(resource, id), body)
  return data
}

export async function translateAdminContent(resource, id, locale, body) {
  const { data } = await adminClient.put(`${itemPath(resource, id)}/translations/${encodeURIComponent(locale)}`, body)
  return data
}

/** publishedAt : actualités seulement (programmation), ISO avec fuseau. */
export async function setAdminContentStatus(resource, id, status, publishedAt) {
  const body = publishedAt ? { status, publishedAt } : { status }
  const { data } = await adminClient.patch(`${itemPath(resource, id)}/status`, body)
  return data
}

// ---------------------------------------------------------------------------
// Double authentification du compte connecté (/admin/me/mfa) : tous les
// rôles, sur leur propre compte. Les codes de secours ne sont reçus qu'une
// fois (génération) et ne sont jamais stockés par le navigateur.
// ---------------------------------------------------------------------------

const RECOVERY_CODE = /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/
const isDate = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value))

/** GET /admin/me/mfa : clé TOTP active et codes de secours restants. */
export async function fetchMfaStatus({ signal } = {}) {
  const { data } = await adminClient.get('/admin/me/mfa', { signal })
  const remaining = Number(data?.recoveryCodes?.remaining)
  if (typeof data?.totp?.enabled !== 'boolean' || !Number.isInteger(remaining) || remaining < 0) {
    throw new Error('Réponse inattendue')
  }
  return {
    totpEnabled: data.totp.enabled,
    enrolledAt: isDate(data.totp.enrolledAt) ? data.totp.enrolledAt : null,
    remaining,
    generatedAt: isDate(data.recoveryCodes.generatedAt) ? data.recoveryCodes.generatedAt : null,
  }
}

/** POST /admin/me/mfa/recovery-codes : nouveau lot (l'ancien ne fonctionne plus). */
export async function generateRecoveryCodes() {
  const { data } = await adminClient.post('/admin/me/mfa/recovery-codes')
  const codes = Array.isArray(data?.codes) ? data.codes.filter((c) => typeof c === 'string' && RECOVERY_CODE.test(c)) : []
  if (codes.length === 0 || codes.length !== data.codes.length) throw new Error('Réponse inattendue')
  return { codes, generatedAt: isDate(data.generatedAt) ? data.generatedAt : null }
}

/** POST /admin/me/mfa/recovery : téléphone perdu ; la clé TOTP du compte est retirée. */
export async function redeemRecoveryCode(code) {
  const { data } = await adminClient.post('/admin/me/mfa/recovery', { code })
  return { remaining: Number.isInteger(data?.remaining) ? data.remaining : 0 }
}

/** POST /admin/me/mfa/totp/rotate : garde la nouvelle clé vérifiée, retire les autres. */
export async function rotateTotpKey(factorId) {
  await adminClient.post('/admin/me/mfa/totp/rotate', { factorId })
}

/**
 * Message d'erreur d'une écriture : clé i18n (errors.*) et, pour un conflit
 * (409), le message de l'API, rédigé par le backend (jamais de détail SQL).
 */
export function describeAdminError(error) {
  if (error instanceof AdminForbiddenError) return { key: error.mfa ? 'errors.mfa' : 'errors.forbidden' }
  if (error instanceof AdminUnauthorizedError) return { key: 'errors.session' }
  const status = error?.response?.status
  if (status === 404) return { key: 'errors.notFound' }
  if (status === 409) {
    const message = error.response.data?.message
    return { key: 'errors.conflict', detail: typeof message === 'string' ? message.slice(0, 300) : null }
  }
  if (status === 400) return { key: 'errors.invalid' }
  if (status === 429) return { key: 'errors.rateLimited' }
  return { key: 'errors.generic' }
}

// ---------------------------------------------------------------------------
// Médias (/admin/media) : lecture T E A ; dépôt et texte alternatif E A ;
// suppression A (matrice-permissions.md). L'API vérifie type, extension,
// signature et taille du fichier.
// ---------------------------------------------------------------------------

/** params : { page, limit, kind } (kind : image ou pdf, facultatif). */
export async function listAdminMedia(params, { signal } = {}) {
  const { data } = await adminClient.get('/admin/media', { params, signal })
  return data
}

/** Fiche d'un média : aperçu (URL de 5 min si privé) et utilisations. */
export async function fetchAdminMedia(id, { signal } = {}) {
  const { data } = await adminClient.get(`/admin/media/${encodeId(id)}`, { signal })
  return data
}

/** Dépôt d'un fichier (multipart) ; le navigateur fixe l'en-tête et la frontière. */
export async function uploadAdminMedia(file, altText) {
  const form = new FormData()
  if (altText) form.append('altText', altText)
  form.append('file', file)
  const { data } = await adminClient.post('/admin/media', form)
  return data
}

/** altText : null efface le texte alternatif. */
export async function updateAdminMediaAlt(id, altText) {
  const { data } = await adminClient.patch(`/admin/media/${encodeId(id)}`, { altText })
  return data
}

export async function deleteAdminMedia(id) {
  await adminClient.delete(`/admin/media/${encodeId(id)}`)
}

/**
 * Erreur d'une action sur un média : fichier trop volumineux (413), type
 * refusé (415), ou refus rédigé par l'API (400 « PDF refusé », 409).
 */
export function describeMediaError(error) {
  const status = error?.response?.status
  if (status === 413) return { key: 'media.errors.tooLarge' }
  if (status === 415) return { key: 'media.errors.type' }
  if (status === 400 || status === 409) {
    const message = error.response.data?.message
    if (typeof message === 'string') return { key: status === 400 ? 'media.errors.refused' : 'errors.conflict', detail: message.slice(0, 300) }
  }
  return describeAdminError(error)
}

// ---------------------------------------------------------------------------
// Gestion (M7 PR D) : messages de contact, utilisateurs, journal et
// paramètres (Administrateur) ; traductions manquantes (T E A).
// ---------------------------------------------------------------------------

/** params : { page, limit, status }. */
export async function listContactMessages(params, { signal } = {}) {
  const { data } = await adminClient.get('/admin/contact-messages', { params, signal })
  return data
}

export async function fetchContactMessage(id, { signal } = {}) {
  const { data } = await adminClient.get(`/admin/contact-messages/${encodeId(id)}`, { signal })
  return data
}

/** body : { status?, internalNotes? } (seuls champs acceptés par l'API). */
export async function updateContactMessage(id, body) {
  const { data } = await adminClient.patch(`/admin/contact-messages/${encodeId(id)}`, body)
  return data
}

export async function deleteContactMessage(id) {
  await adminClient.delete(`/admin/contact-messages/${encodeId(id)}`)
}

// ---------------------------------------------------------------------------
// Infolettre (/admin/newsletter, M8) : Administrateur seul.
// ---------------------------------------------------------------------------

/** params : { page, limit, status?, q? }. */
export async function listNewsletterSubscribers(params, { signal } = {}) {
  const { data } = await adminClient.get('/admin/newsletter', { params, signal })
  return data
}

export async function unsubscribeNewsletterSubscriber(id) {
  const { data } = await adminClient.post(`/admin/newsletter/${encodeId(id)}/unsubscribe`)
  return data
}

export async function deleteNewsletterSubscriber(id) {
  await adminClient.delete(`/admin/newsletter/${encodeId(id)}`)
}

/**
 * Export CSV des abonnés confirmés : téléchargé avec le jeton (en-tête
 * Authorization), puis proposé à l'enregistrement. Le contenu n'est gardé
 * ni dans le stockage du navigateur, ni dans l'URL.
 */
export async function exportNewsletterCsv() {
  const { data } = await adminClient.get('/admin/newsletter/export', { responseType: 'blob' })
  return data
}

/** params : { page, limit, q }. */
export async function listAdminUsers(params, { signal } = {}) {
  const { data } = await adminClient.get('/admin/users', { params, signal })
  return data
}

export async function fetchAdminUser(id, { signal } = {}) {
  const { data } = await adminClient.get(`/admin/users/${encodeId(id)}`, { signal })
  return data
}

/** body : { email, role, displayName? } ; l'API envoie l'e-mail d'invitation. */
export async function inviteAdminUser(body) {
  const { data } = await adminClient.post('/admin/users', body)
  return data
}

/** body : { role?, isActive?, displayName? }. */
export async function updateAdminUser(id, body) {
  const { data } = await adminClient.patch(`/admin/users/${encodeId(id)}`, body)
  return data
}

/** params : { page, limit, action, resource, actorId, from, to }. */
export async function listAuditLogs(params, { signal } = {}) {
  const { data } = await adminClient.get('/admin/audit-logs', { params, signal })
  return data
}

export async function fetchAdminSettings({ signal } = {}) {
  const { data } = await adminClient.get('/admin/settings', { signal })
  return data
}

/** body : { siteName?, defaultLocale?, email?, phones? }. */
export async function updateAdminSettings(body) {
  const { data } = await adminClient.patch('/admin/settings', body)
  return data
}

/** body : { url?, sortOrder?, visible? } ; url null retire le lien. */
export async function updateSocialLink(network, body) {
  const { data } = await adminClient.patch(`/admin/settings/social-links/${encodeURIComponent(network)}`, body)
  return data
}

/** params : { page, limit, resource }. */
export async function listTranslationGaps(params, { signal } = {}) {
  const { data } = await adminClient.get('/admin/translations', { params, signal })
  return data
}
