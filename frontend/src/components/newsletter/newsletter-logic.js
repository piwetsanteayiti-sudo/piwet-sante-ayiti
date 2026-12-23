/**
 * Infolettre (M8) : contrôles du formulaire (mêmes règles que l'API, qui
 * revalide) et lecture du jeton dans le fragment du lien (#jeton=…).
 */

export const EMAIL_MAX = 254
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

/** Erreurs du formulaire : { champ: clé i18n }. */
export function validateSubscription({ email, consent }) {
  const errors = {}
  const value = String(email ?? '').trim()
  if (!value) errors.email = 'newsletter.errors.emailRequired'
  else if (value.length > EMAIL_MAX || !EMAIL.test(value)) errors.email = 'newsletter.errors.emailInvalid'
  if (consent !== true) errors.consent = 'newsletter.errors.consentRequired'
  return errors
}

/** Jeton du fragment « #jeton=… » s'il est bien formé, sinon null. */
export function readToken(hash) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''))
  const token = params.get('jeton')
  return token && TOKEN_PATTERN.test(token) ? token : null
}
