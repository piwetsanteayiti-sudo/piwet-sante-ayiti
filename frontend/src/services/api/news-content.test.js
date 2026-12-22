import { apiClient } from './client.js'
import { ContentNotFoundError, InvalidApiResponseError, fetchNews, fetchNewsList, parseNews, parseNewsPage } from './content.js'

const card = (extra = {}) => ({
  slug: 'atelier-formation',
  publishedAt: '2026-03-02T09:00:00.000Z',
  title: 'Atelier de formation',
  summary: 'Résumé',
  cover: { url: 'https://projet.supabase.co/storage/v1/object/public/public-site-media/images/a.webp', alt: 'Atelier' },
  locale: 'fr',
  fallback: false,
  ...extra,
})

describe('API M4 : actualités', () => {
  afterEach(() => vi.restoreAllMocks())

  it('GET /news : langue, page et limite envoyées ; page 1 omise', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { data: [card()], meta: { page: 1, limit: 9, total: 1, totalPages: 1 } },
    })
    const result = await fetchNewsList({ locale: 'ht', page: 1, limit: 9 })
    expect(get).toHaveBeenCalledWith('/news', expect.objectContaining({ params: { locale: 'ht', limit: 9 } }))
    expect(result).toEqual({
      items: [
        {
          slug: 'atelier-formation',
          publishedAt: '2026-03-02T09:00:00.000Z',
          title: 'Atelier de formation',
          summary: 'Résumé',
          cover: { url: 'https://projet.supabase.co/storage/v1/object/public/public-site-media/images/a.webp', alt: 'Atelier' },
          locale: 'fr',
          fallback: false,
        },
      ],
      meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
    })
    await fetchNewsList({ locale: 'fr', page: 3 })
    expect(get).toHaveBeenLastCalledWith('/news', expect.objectContaining({ params: { locale: 'fr', page: 3 } }))
  })

  it('écarte les cartes mal formées (slug, date, titre) et une couverture non https', () => {
    const page = parseNewsPage({
      data: [
        card({ slug: 'ok' }),
        card({ slug: '../admin' }),
        card({ publishedAt: 'demain' }),
        card({ title: 42 }),
        card({ slug: 'image-http', cover: { url: 'http://pirate.example/a.png', alt: null } }),
        card({ slug: 'image-js', cover: { url: 'javascript:alert(1)', alt: null } }),
      ],
      meta: { page: 1, limit: 9, total: 6, totalPages: 1 },
    })
    expect(page.items.map((n) => [n.slug, n.cover])).toEqual([
      ['ok', expect.objectContaining({ alt: 'Atelier' })],
      ['image-http', null],
      ['image-js', null],
    ])
  })

  it('réponse HTML ou sans pagination → rejetée', () => {
    expect(() => parseNewsPage('<!DOCTYPE html>')).toThrow(InvalidApiResponseError)
    expect(() => parseNewsPage({ data: [], meta: { page: 1 } })).toThrow(InvalidApiResponseError)
    expect(() => parseNews({ slug: 'a', title: 'T' })).toThrow(InvalidApiResponseError)
  })

  it('GET /news/:slug : fiche (corps, SEO), slug encodé ; 404 → ContentNotFoundError', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: { ...card(), body: '<p>Corps</p>', seoTitle: 'SEO', seoDescription: null },
    })
    expect(await fetchNews('atelier-formation', 'fr')).toMatchObject({ body: '<p>Corps</p>', seoTitle: 'SEO', seoDescription: null })
    expect(get).toHaveBeenCalledWith('/news/atelier-formation', expect.objectContaining({ params: { locale: 'fr' } }))

    get.mockRejectedValueOnce({ response: { status: 404 } })
    await expect(fetchNews('a/b', 'fr')).rejects.toBeInstanceOf(ContentNotFoundError)
    expect(get).toHaveBeenLastCalledWith('/news/a%2Fb', expect.anything())
  })
})
