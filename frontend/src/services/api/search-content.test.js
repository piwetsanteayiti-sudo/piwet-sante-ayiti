import { apiClient } from './client.js'
import { InvalidApiResponseError, fetchSearch, parseSearchPage } from './content.js'

const result = (extra = {}) => ({
  type: 'expertise',
  slug: 'sante-publique',
  title: 'Santé publique',
  excerpt: 'Prévention',
  locale: 'fr',
  fallback: false,
  ...extra,
})
const meta = { page: 1, limit: 10, total: 1, totalPages: 1 }
const counts = { page: 0, expertise: 1, service: 0, publication: 0, news: 0 }

describe('API M6 : recherche globale', () => {
  afterEach(() => vi.restoreAllMocks())

  it('GET /search : q et langue envoyés ; type, page > 1 et limite si fournis', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [result()], meta, counts } })
    const page = await fetchSearch({ q: 'santé', locale: 'ht', page: 1, limit: 10 })
    expect(get).toHaveBeenCalledWith('/search', expect.objectContaining({ params: { q: 'santé', locale: 'ht', limit: 10 } }))
    expect(page).toEqual({
      items: [{ type: 'expertise', slug: 'sante-publique', pageType: null, title: 'Santé publique', excerpt: 'Prévention', locale: 'fr', fallback: false }],
      meta,
      counts,
    })
    await fetchSearch({ q: 'x y', locale: 'fr', type: 'news', page: 3 })
    expect(get).toHaveBeenLastCalledWith('/search', expect.objectContaining({ params: { q: 'x y', locale: 'fr', type: 'news', page: 3 } }))
  })

  it('écarte les résultats mal formés sans faire échouer la page', () => {
    const page = parseSearchPage({
      data: [
        result(),
        result({ type: 'membre' }),
        result({ slug: '../admin' }),
        result({ title: 42 }),
        result({ type: 'page', slug: 'accueil' }),
        result({ type: 'page', slug: 'page-libre', pageType: 'standard' }),
        result({ type: 'page', slug: 'mission', pageType: 'about_section', excerpt: null, locale: 'xx' }),
        'texte',
      ],
      meta,
      counts: { ...counts, inconnu: 5, news: -1, page: 'deux' },
    })
    expect(page.items.map((i) => i.slug)).toEqual(['sante-publique', 'mission'])
    expect(page.items[1]).toMatchObject({ pageType: 'about_section', excerpt: '', locale: null })
    expect(page.counts).toEqual({ page: 0, expertise: 1, service: 0, publication: 0, news: 0 })
  })

  it('refuse une réponse inattendue (page HTML, méta manquante ou invalide)', () => {
    expect(() => parseSearchPage('<!doctype html>')).toThrow(InvalidApiResponseError)
    expect(() => parseSearchPage({ data: [] })).toThrow(InvalidApiResponseError)
    expect(() => parseSearchPage({ data: [], meta: { ...meta, total: -1 } })).toThrow(InvalidApiResponseError)
    expect(parseSearchPage({ data: [], meta }).counts).toEqual({ page: 0, expertise: 0, service: 0, publication: 0, news: 0 })
  })
})
