/**
 * Règles de la session d'administration (décisions M7), sans React ni
 * réseau, pour être testées seules.
 */

/** Déconnexion automatique après 30 minutes sans activité (politique § 6). */
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000
/** Fréquence de vérification de l'inactivité. */
export const IDLE_CHECK_MS = 15 * 1000

/** Clés sessionStorage (effacées à la déconnexion et à la fermeture de l'onglet). */
export const LAST_ACTIVITY_KEY = 'piwet.admin.lastActivity'
export const PASSWORD_SETUP_KEY = 'piwet.admin.passwordSetup'

/** Longueur minimale du mot de passe (supabase/config.jsonc : minimum_password_length). */
export const PASSWORD_MIN_LENGTH = 12

/**
 * Classes de caractères exigées par Supabase Auth (réglage « Password
 * requirements » = lower_upper_letters_digits_symbols, aligné sur
 * supabase/config.jsonc). Mêmes ensembles que GoTrue : lettres non accentuées,
 * chiffres, symboles ASCII.
 */
const PASSWORD_CLASSES = [
  ['lower', /[a-z]/],
  ['upper', /[A-Z]/],
  ['digit', /[0-9]/],
  ['symbol', /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/],
]

/** Classes absentes du mot de passe (vide si toutes sont présentes). */
export function missingPasswordClasses(password) {
  const value = String(password ?? '')
  return PASSWORD_CLASSES.filter(([, pattern]) => !pattern.test(value)).map(([name]) => name)
}

/** États de la session où l'utilisateur a un jeton Supabase. */
export const SIGNED_IN_STATUSES = ['password-setup', 'mfa-challenge', 'mfa-enroll', 'authenticated']

export function isIdle(lastActivity, now, timeout = IDLE_TIMEOUT_MS) {
  return Number.isFinite(lastActivity) && now - lastActivity >= timeout
}

/**
 * Étape avant la lecture du profil :
 * - un facteur TOTP vérifié existe mais la session est aal1 → demander le
 *   code (quel que soit le rôle) ;
 * - lien d'invitation ou de réinitialisation → choisir le mot de passe.
 * null : passer à GET /admin/me.
 */
export function stepBeforeProfile({ currentLevel, nextLevel, passwordSetup }) {
  if (currentLevel === 'aal1' && nextLevel === 'aal2') return 'mfa-challenge'
  if (passwordSetup) return 'password-setup'
  return null
}

/**
 * Étape après GET /admin/me : un rôle soumis au MFA obligatoire sans session
 * aal2 doit activer la double authentification (il n'a aucun facteur, sinon
 * stepBeforeProfile aurait demandé le code). L'API refuse de toute façon ses
 * requêtes (403) tant qu'il n'est pas en aal2.
 */
export function stepAfterProfile(profile) {
  if (profile.mfaRequired && profile.aal !== 'aal2') return 'mfa-enroll'
  return 'authenticated'
}

/** Code TOTP : exactement 6 chiffres (espaces ignorés). */
export function normalizeTotpCode(value) {
  const code = String(value ?? '').replace(/\s/g, '')
  return /^\d{6}$/.test(code) ? code : null
}

/**
 * Code de secours : 16 lettres ou chiffres, tirets et espaces ignorés, casse
 * libre. Renvoyé au format de l'API (ABCD-EFGH-JKMN-PQRS), sinon null.
 */
export function normalizeRecoveryCode(value) {
  const code = String(value ?? '').toUpperCase().replace(/[\s-]/g, '')
  return /^[A-Z0-9]{16}$/.test(code) ? code.match(/.{4}/g).join('-') : null
}

/** Le QR code renvoyé par Supabase est une image SVG en data URL : rien d'autre n'est affiché. */
export function safeQrCode(value) {
  return typeof value === 'string' && value.startsWith('data:image/svg+xml') ? value : null
}

/**
 * Échec de connexion → motif : identifiants refusés, trop de tentatives ou
 * service injoignable (réseau, Supabase Auth arrêté). Toujours le même motif
 * pour une adresse inconnue et un mauvais mot de passe.
 */
export function signInErrorReason(error) {
  if (!error) return null
  if (error.status === 429) return 'rate-limited'
  if (error.name === 'AuthRetryableFetchError' || !error.status) return 'unavailable'
  return 'invalid'
}

/** Erreur Supabase Auth → motif affichable (jamais le message brut). */
export function authErrorReason(error) {
  if (!error) return null
  if (error.status === 429 || error.code === 'over_request_rate_limit') return 'rate-limited'
  if (error.code === 'weak_password') return 'weak'
  if (error.code === 'same_password') return 'same'
  return 'failed'
}
