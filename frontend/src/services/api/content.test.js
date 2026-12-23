import { apiClient } from './client.js'
import {
  ApiNotConfiguredError,
  fetchNavigation,
  fetchSiteSettings,
  InvalidApiResponseError,
  parseNavigation,
  parseSiteSettings,
} from './content.js'

const HTML_PAGE = '<!DOCTYPE html><html lang="ht"><body><div>…</div></body></html>'

describe('réponses de l’API vérifiées avant usage', () => {
  let get
  beforeEach(() => {
    get = vi.spyOn(apiClient, 'get')
  })
  afterEach(() => vi.restoreAllMocks())

  it('rejette une page HTML renvoyée à la place du menu (bug du serveur Vite)', async () => {
    get.mockResolvedValue({ data: HTML_PAGE })
    await expect(fetchNavigation('ht')).rejects.toBeInstanceOf(InvalidApiResponseError)
  })

  it('rejette une page HTML renvoyée à la place des paramètres', async () => {
    get.mockResolvedValue({ data: HTML_PAGE })
    await expect(fetchSiteSettings('ht')).rejects.toBeInstanceOf(InvalidApiResponseError)
  })

  it('n’envoie aucune requête si VITE_API_URL n’est pas défini', async () => {
    const baseURL = apiClient.defaults.baseURL
    apiClient.defaults.baseURL = undefined
    try {
      await expect(fetchNavigation('fr')).rejects.toBeInstanceOf(ApiNotConfiguredError)
      expect(get).not.toHaveBeenCalled()
    } finally {
      apiClient.defaults.baseURL = baseURL
    }
  })

  it('transmet une réponse valide, avec la langue en paramètre', async () => {
    get.mockResolvedValue({
      data: [{ route: '/', label: 'Akèy', locale: 'ht', fallback: false, children: [] }],
    })
    await expect(fetchNavigation('ht')).resolves.toEqual([
      { route: '/', label: 'Akèy', locale: 'ht', fallback: false, children: [] },
    ])
    expect(get).toHaveBeenCalledWith('/navigation', expect.objectContaining({ params: { locale: 'ht' } }))
  })
})

describe('parseNavigation', () => {
  it('écarte les entrées mal formées, à tous les niveaux', () => {
    expect(
      parseNavigation([
        null,
        'texte',
        { route: '/a-propos' },
        { route: '/expertise', label: 'Expertise', children: [{ label: 42 }, { route: '/x', label: 'X' }] },
      ]),
    ).toEqual([
      {
        route: '/expertise',
        label: 'Expertise',
        locale: null,
        fallback: false,
        children: [{ route: '/x', label: 'X', locale: null, fallback: false, children: [] }],
      },
    ])
  })

  it('refuse tout ce qui n’est pas une liste', () => {
    expect(() => parseNavigation({ items: [] })).toThrow(InvalidApiResponseError)
  })
})

describe('parseSiteSettings', () => {
  it('neutralise les champs de mauvais type (repli sur les valeurs par défaut)', () => {
    expect(
      parseSiteSettings({ email: 12, phones: 'x', socialLinks: [{ network: 'x' }, { network: 'facebook', url: 'https://f.com/p' }] }),
    ).toEqual({
      siteName: null,
      defaultLocale: null,
      email: null,
      phones: null,
      socialLinks: [{ network: 'facebook', url: 'https://f.com/p' }],
      newsletterEnabled: false,
    })
    // Infolettre (M8) : seul un booléen true l'active.
    expect(parseSiteSettings({ newsletterEnabled: 'true' }).newsletterEnabled).toBe(false)
    expect(parseSiteSettings({ newsletterEnabled: true }).newsletterEnabled).toBe(true)
  })

  it('refuse une liste ou une valeur vide', () => {
    expect(() => parseSiteSettings([])).toThrow(InvalidApiResponseError)
    expect(() => parseSiteSettings(null)).toThrow(InvalidApiResponseError)
  })
})
