import { apiClient } from './client.js'
import {
  ContentNotFoundError,
  InvalidApiResponseError,
  fetchExpertise,
  fetchExpertiseList,
  fetchService,
  fetchServiceList,
  parseCatalogList,
} from './content.js'

describe('API M2 : domaines d’expertise et services', () => {
  let get
  beforeEach(() => {
    get = vi.spyOn(apiClient, 'get')
  })
  afterEach(() => vi.restoreAllMocks())

  it('ramène `name` (domaines) et `title` (services) au même `label`', async () => {
    get.mockResolvedValueOnce({ data: [{ slug: 'sante-publique', icon: 'public-health', name: 'Santé publique', locale: 'fr' }] })
    expect(await fetchExpertiseList('fr')).toEqual([
      { slug: 'sante-publique', icon: 'public-health', label: 'Santé publique', shortDescription: null, locale: 'fr', fallback: false },
    ])
    get.mockResolvedValueOnce({ data: [{ slug: 'conseil', icon: 'consulting', title: 'Conseil', locale: 'ht', fallback: true }] })
    expect((await fetchServiceList('ht'))[0]).toMatchObject({ label: 'Conseil', locale: 'ht', fallback: true })
    expect(get).toHaveBeenLastCalledWith('/services', expect.objectContaining({ params: { locale: 'ht' } }))
  })

  it('fiche : slug encodé, 404 → ContentNotFoundError, champs détaillés', async () => {
    get.mockResolvedValueOnce({ data: { slug: 'a', name: 'A', description: '<p>x</p>', seoTitle: 'SEO' } })
    expect(await fetchExpertise('a/../admin', 'fr')).toMatchObject({ label: 'A', description: '<p>x</p>', seoTitle: 'SEO', seoDescription: null })
    expect(get).toHaveBeenCalledWith('/expertise/a%2F..%2Fadmin', expect.anything())

    get.mockRejectedValueOnce(Object.assign(new Error('404'), { response: { status: 404 } }))
    await expect(fetchService('inconnu', 'fr')).rejects.toBeInstanceOf(ContentNotFoundError)
  })

  it('réponse HTML ou objet à la place d’une liste → rejetée ; fiche sans libellé → rejetée', async () => {
    get.mockResolvedValueOnce({ data: '<!DOCTYPE html><html></html>' })
    await expect(fetchExpertiseList('fr')).rejects.toBeInstanceOf(InvalidApiResponseError)
    get.mockResolvedValueOnce({ data: { slug: 'x', title: 'Mauvais champ' } })
    await expect(fetchExpertise('x', 'fr')).rejects.toBeInstanceOf(InvalidApiResponseError)
  })

  it('parseCatalogList écarte les éléments mal formés sans faire échouer la page', () => {
    const list = parseCatalogList(
      [{ slug: 'ok', title: 'OK' }, { slug: 'sans-libelle' }, null, 'x', { title: 'sans slug' }],
      'title',
      '/services',
    )
    expect(list.map((e) => e.slug)).toEqual(['ok'])
    expect(() => parseCatalogList({}, 'title', '/services')).toThrow(InvalidApiResponseError)
  })
})
