import { createClient } from '@supabase/supabase-js'

/**
 * Client Supabase Auth de l'espace /admin (CLAUDE.md, règle 3).
 *
 * - Seul fichier du frontend autorisé à importer @supabase/supabase-js (un
 *   test le vérifie). Il n'expose que `client.auth` : aucune lecture ni
 *   écriture de données métier dans Supabase depuis le navigateur.
 * - Clé PUBLIQUE uniquement (publishable `sb_publishable_…` ou ancienne clé
 *   anon). Une clé secrète ou service_role est refusée : le client n'est pas
 *   créé et la connexion reste indisponible.
 * - Session dans sessionStorage (décision M7) : elle disparaît à la fermeture
 *   de l'onglet ; aucun cookie, donc pas de CSRF [M09].
 * - Flux implicite : le lien d'invitation ou de réinitialisation envoyé par
 *   Supabase Auth porte les jetons dans le fragment (#…) de l'URL, jamais
 *   transmis au serveur ; le client le lit puis l'efface aussitôt.
 */

export const AUTH_STORAGE_KEY = 'piwet.admin.auth'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

/** Rôle porté par une clé au format JWT (ancienne clé anon / service_role). */
function jwtRole(key) {
  const parts = key.split('.')
  if (parts.length !== 3) return null
  try {
    const json = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))
    return JSON.parse(json).role ?? null
  } catch {
    return null
  }
}

/**
 * Lit et vérifie la configuration publique. Renvoie null si elle est absente
 * ou refusée (URL non https hors poste local, clé non publique).
 */
export function readAuthConfig(env) {
  const rawUrl = env?.VITE_SUPABASE_URL?.trim()
  const key = env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!rawUrl || !key) return null

  let url
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  const local = url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)
  if (url.protocol !== 'https:' && !local) return null

  // Garde-fou : une clé secrète n'a rien à faire dans le navigateur.
  if (key.startsWith('sb_secret_')) return null
  const role = jwtRole(key)
  if (key.startsWith('eyJ') && role !== 'anon') return null
  if (!key.startsWith('eyJ') && !key.startsWith('sb_publishable_')) return null

  return { url: url.origin, key }
}

let auth

/**
 * Client Supabase Auth, créé au premier appel dans le navigateur (jamais
 * pendant le pré-rendu). null si la configuration est absente ou refusée.
 */
export function getSupabaseAuth() {
  if (auth !== undefined) return auth
  if (typeof window === 'undefined') return null
  const config = readAuthConfig(import.meta.env)
  if (!config) {
    auth = null
    return auth
  }
  const client = createClient(config.url, config.key, {
    auth: {
      storage: window.sessionStorage,
      storageKey: AUTH_STORAGE_KEY,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'implicit',
    },
  })
  auth = client.auth
  return auth
}

/**
 * Type de lien Supabase Auth présent dans le fragment de l'URL (invitation
 * ou réinitialisation du mot de passe), à lire AVANT la création du client,
 * qui efface le fragment. Seuls ces deux types sont reconnus.
 */
export function readAuthLinkType(hash) {
  if (!hash || hash.length < 2) return null
  const params = new URLSearchParams(hash.slice(1))
  if (!params.has('access_token')) return null
  const type = params.get('type')
  return type === 'invite' || type === 'recovery' ? type : null
}

/** true si le fragment signale un lien refusé (expiré ou déjà utilisé). */
export function hasAuthLinkError(hash) {
  if (!hash || hash.length < 2) return false
  const params = new URLSearchParams(hash.slice(1))
  return params.has('error') || params.has('error_code')
}
