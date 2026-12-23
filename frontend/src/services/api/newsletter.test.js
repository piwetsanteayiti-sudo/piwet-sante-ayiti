import { apiClient } from './client.js'
import { InvalidApiResponseError } from './content.js'
import {
  NewsletterInvalidLinkError,
  NewsletterRateLimitError,
  NewsletterRejectedError,
  NewsletterUnavailableError,
  confirmNewsletter,
  subscribeNewsletter,
  unsubscribeNewsletter,
} from './newsletter.js'

const reject = (status) => Object.assign(new Error(String(status)), { response: { status } })

describe('API M8 : infolettre', () => {
  afterEach(() => vi.restoreAllMocks())

  it('inscription : consentement envoyé, champ piège seulement s’il est rempli', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { status: 'pending' } })
    await expect(subscribeNewsletter({ email: 'a@b.org', locale: 'ht' })).resolves.toEqual({ status: 'pending' })
    expect(post).toHaveBeenCalledWith('/newsletter/subscriptions', { email: 'a@b.org', locale: 'ht', consent: true }, expect.anything())
    await subscribeNewsletter({ email: 'a@b.org', locale: 'fr', website: 'x' })
    expect(post.mock.calls[1][1]).toEqual({ email: 'a@b.org', locale: 'fr', consent: true, website: 'x' })
  })

  it('jeton dans le corps, jamais dans l’URL', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: { status: 'confirmed' } }).mockResolvedValueOnce({ data: { status: 'unsubscribed' } })
    await confirmNewsletter('T'.repeat(43))
    await unsubscribeNewsletter('U'.repeat(43))
    expect(post.mock.calls.map((c) => c[0])).toEqual(['/newsletter/confirmations', '/newsletter/unsubscriptions'])
    expect(post.mock.calls[0][1]).toEqual({ token: 'T'.repeat(43) })
  })

  it('traduit les erreurs : 400, 404, 429 ; réponse inattendue refusée', async () => {
    const post = vi.spyOn(apiClient, 'post')
    post.mockRejectedValueOnce(reject(400))
    await expect(subscribeNewsletter({ email: 'a@b.org', locale: 'fr' })).rejects.toBeInstanceOf(NewsletterRejectedError)
    post.mockRejectedValueOnce(reject(400))
    await expect(confirmNewsletter('T'.repeat(43))).rejects.toBeInstanceOf(NewsletterInvalidLinkError)
    post.mockRejectedValueOnce(reject(404))
    await expect(unsubscribeNewsletter('T'.repeat(43))).rejects.toBeInstanceOf(NewsletterUnavailableError)
    post.mockRejectedValueOnce(reject(429))
    await expect(subscribeNewsletter({ email: 'a@b.org', locale: 'fr' })).rejects.toBeInstanceOf(NewsletterRateLimitError)
    post.mockResolvedValueOnce({ data: '<html>' })
    await expect(subscribeNewsletter({ email: 'a@b.org', locale: 'fr' })).rejects.toBeInstanceOf(InvalidApiResponseError)
  })
})
