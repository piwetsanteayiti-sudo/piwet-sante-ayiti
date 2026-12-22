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
