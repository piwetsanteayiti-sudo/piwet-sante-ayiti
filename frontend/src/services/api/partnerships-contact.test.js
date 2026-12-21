import { apiClient } from './client.js'
import {
  ContactRateLimitError,
  ContactRejectedError,
  InvalidApiResponseError,
  fetchPartnerships,
  parsePartnerships,
  sendContactMessage,
} from './content.js'

describe('API M5 : partenariats', () => {
  afterEach(() => vi.restoreAllMocks())

  it('ramène `name` (types) et `title` (axes) au même `label`, écarte les éléments mal formés', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        types: [
          { slug: 'secteur-prive', icon: 'private-sector', name: 'Secteur privé', description: 'Entreprises.', locale: 'fr' },
          { slug: 'sans-nom', icon: 'hospitals' },
          'texte',
        ],
        axes: [{ slug: 'renforcement', icon: 'capacity-building', title: 'Ranfòsman', locale: 'ht', fallback: false }],
      },
    })
    expect(await fetchPartnerships('ht')).toEqual({
      types: [{ slug: 'secteur-prive', icon: 'private-sector', label: 'Secteur privé', description: 'Entreprises.', locale: 'fr', fallback: false }],
      axes: [{ slug: 'renforcement', icon: 'capacity-building', label: 'Ranfòsman', description: null, locale: 'ht', fallback: false }],
    })
    expect(get).toHaveBeenCalledWith('/partnerships', expect.objectContaining({ params: { locale: 'ht' } }))
  })

  it('réponse HTML ou sans listes → rejetée', () => {
    expect(() => parsePartnerships('<!DOCTYPE html>')).toThrow(InvalidApiResponseError)
    expect(() => parsePartnerships({ types: [] })).toThrow(InvalidApiResponseError)
  })
})

describe('API M5 : envoi du formulaire de contact', () => {
  const message = {
    fullName: 'Marie Joseph',
    email: 'marie@exemple.ht',
    organization: 'Ministère',
    subject: 'partnership',
    message: 'Nous souhaitons discuter d’un partenariat.',
    locale: 'fr',
  }
  afterEach(() => vi.restoreAllMocks())

  it('POST /contact en JSON, sans le champ piège s’il est vide ; renvoie la référence', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { reference: 'C-1A2B3C4D' } })
    expect(await sendContactMessage({ ...message, website: '' })).toEqual({ reference: 'C-1A2B3C4D' })
    expect(post).toHaveBeenCalledWith('/contact', message, { headers: { 'Content-Type': 'application/json' } })
  })

  it('champ piège rempli : transmis tel quel (l’API ne l’enregistre pas)', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { reference: 'C-00000000' } })
    await sendContactMessage({ ...message, website: 'https://spam.example' })
    expect(post.mock.calls[0][1]).toMatchObject({ website: 'https://spam.example' })
  })

  it('400 → ContactRejectedError ; 429 → ContactRateLimitError ; autre erreur propagée', async () => {
    const post = vi.spyOn(apiClient, 'post')
    post.mockRejectedValueOnce(Object.assign(new Error('400'), { response: { status: 400 } }))
    await expect(sendContactMessage(message)).rejects.toBeInstanceOf(ContactRejectedError)
    post.mockRejectedValueOnce(Object.assign(new Error('429'), { response: { status: 429 } }))
    await expect(sendContactMessage(message)).rejects.toBeInstanceOf(ContactRateLimitError)
    const network = new Error('Network Error')
    post.mockRejectedValueOnce(network)
    await expect(sendContactMessage(message)).rejects.toBe(network)
  })

  it('référence absente ou mal formée → réponse rejetée', async () => {
    const post = vi.spyOn(apiClient, 'post')
    for (const data of [{}, { reference: '<img src=x>' }, '<!DOCTYPE html>']) {
      post.mockResolvedValueOnce({ data })
      await expect(sendContactMessage(message)).rejects.toBeInstanceOf(InvalidApiResponseError)
    }
  })
})
