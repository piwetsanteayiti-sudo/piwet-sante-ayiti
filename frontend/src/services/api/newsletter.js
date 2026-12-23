import { apiClient } from './client.js'
import { ApiNotConfiguredError, InvalidApiResponseError } from './content.js'

/**
 * Infolettre (M8) : inscription, confirmation et désabonnement par l'API
 * (CLAUDE.md règle 3). Les jetons voyagent dans le corps de la requête,
 * jamais dans l'URL.
 */

/** Trop de demandes en peu de temps (429). */
export class NewsletterRateLimitError extends Error {}
/** Données refusées par l'API (400). */
export class NewsletterRejectedError extends Error {}
/** Infolettre désactivée (404). */
export class NewsletterUnavailableError extends Error {}
/** Lien de confirmation ou de désabonnement invalide, expiré ou déjà utilisé (400). */
export class NewsletterInvalidLinkError extends Error {}

const JSON_HEADERS = { headers: { 'Content-Type': 'application/json' } }

async function post(path, body, onBadRequest) {
  if (!apiClient.defaults.baseURL) throw new ApiNotConfiguredError()
  try {
    const { data } = await apiClient.post(path, body, JSON_HEADERS)
    return data
  } catch (error) {
    const status = error?.response?.status
    if (status === 400) throw new onBadRequest()
    if (status === 404) throw new NewsletterUnavailableError()
    if (status === 429) throw new NewsletterRateLimitError()
    throw error
  }
}

/** POST /newsletter/subscriptions : même réponse que l'adresse soit connue ou non. */
export async function subscribeNewsletter({ email, locale, website = '' }) {
  const body = { email, locale, consent: true }
  if (website) body.website = website
  const data = await post('/newsletter/subscriptions', body, NewsletterRejectedError)
  if (data?.status !== 'pending') throw new InvalidApiResponseError('/newsletter/subscriptions')
  return { status: 'pending' }
}

/** POST /newsletter/confirmations. */
export async function confirmNewsletter(token) {
  const data = await post('/newsletter/confirmations', { token }, NewsletterInvalidLinkError)
  if (data?.status !== 'confirmed') throw new InvalidApiResponseError('/newsletter/confirmations')
  return { status: 'confirmed' }
}

/** POST /newsletter/unsubscriptions. */
export async function unsubscribeNewsletter(token) {
  const data = await post('/newsletter/unsubscriptions', { token }, NewsletterInvalidLinkError)
  if (data?.status !== 'unsubscribed') throw new InvalidApiResponseError('/newsletter/unsubscriptions')
  return { status: 'unsubscribed' }
}
