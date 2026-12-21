import { apiClient } from './client.js'
import {
  ContentNotFoundError,
  InvalidApiResponseError,
  fetchPublication,
  fetchPublications,
  parsePublicationsPage,
  safeFileUrl,
} from './content.js'

const PAGE = {
  data: [
    {
      slug: 'rapport-artibonite',
      type: 'technical-report',
      publicationDate: '2025-03-15',
      authors: 'Équipe PIWÈT',
      title: 'Rapport Artibonite',
      summary: 'Résumé',
      cover: { url: 'https://x.supabase.co/storage/v1/object/public/public-site-media/images/a.webp', alt: 'Couverture' },
      pdf: { url: 'https://x.supabase.co/storage/v1/object/public/public-publications/documents/a.pdf', sizeBytes: 245000 },
      locale: 'fr',
      fallback: false,
    },
  ],
  meta: { page: 1, limit: 6, total: 1, totalPages: 1 },
  facets: {
    categories: [{ value: 'technical-report', total: 1 }, { value: 'inconnue', total: 3 }],
    years: [{ value: 2025, total: 1 }],
    total: 1,
  },
}

describe('API M3 : publications', () => {
  let get
  beforeEach(() => {
    get = vi.spyOn(apiClient, 'get')
  })
  afterEach(() => vi.restoreAllMocks())

  it('n’envoie que les filtres renseignés', async () => {
    get.mockResolvedValue({ data: PAGE })
    await fetchPublications({ locale: 'fr', category: null, year: null, q: '', page: 1, limit: 6 })
    expect(get).toHaveBeenLastCalledWith('/publications', expect.objectContaining({ params: { locale: 'fr', limit: 6 } }))
    await fetchPublications({ locale: 'ht', category: 'study', year: 2024, q: 'santé', page: 3, limit: 6 })
    expect(get).toHaveBeenLastCalledWith(
      '/publications',
      expect.objectContaining({ params: { locale: 'ht', category: 'study', year: 2024, q: 'santé', page: 3, limit: 6 } }),
    )
  })

  it('lit cartes, pagination et facettes ; écarte une catégorie inconnue', async () => {
    get.mockResolvedValue({ data: PAGE })
    const result = await fetchPublications({ locale: 'fr' })
    expect(result.items[0]).toMatchObject({
      slug: 'rapport-artibonite',
      type: 'technical-report',
      cover: { alt: 'Couverture' },
      pdf: { sizeBytes: 245000 },
    })
    expect(result.meta).toEqual({ page: 1, limit: 6, total: 1, totalPages: 1 })
    expect(result.facets.categories).toEqual([{ value: 'technical-report', total: 1 }])
  })

  it('fichier en http, javascript: ou data: → non lié ; carte mal formée écartée', () => {
    const bad = (url) => ({ ...PAGE.data[0], slug: 'b', cover: { url }, pdf: { url, sizeBytes: 1 } })
    const result = parsePublicationsPage({
      ...PAGE,
      data: [bad('javascript:alert(1)'), bad('data:application/pdf;base64,AAAA'), bad('http://evil.example/a.pdf'), { slug: 'sans-titre' }],
    })
    expect(result.items).toHaveLength(3)
    for (const item of result.items) {
      expect(item.cover).toBeNull()
      expect(item.pdf).toBeNull()
    }
    expect(safeFileUrl('https://x.supabase.co/a.pdf')).toBe('https://x.supabase.co/a.pdf')
    expect(safeFileUrl('//evil.example/a.pdf')).toBeNull()
  })

  it('réponse HTML ou méta incomplète → InvalidApiResponseError', async () => {
    get.mockResolvedValueOnce({ data: '<!DOCTYPE html>' })
    await expect(fetchPublications({ locale: 'fr' })).rejects.toBeInstanceOf(InvalidApiResponseError)
    get.mockResolvedValueOnce({ data: { data: [], meta: { page: 1 } } })
    await expect(fetchPublications({ locale: 'fr' })).rejects.toBeInstanceOf(InvalidApiResponseError)
  })

  it('fiche : slug encodé, DOI invalide ignoré, 404 → ContentNotFoundError', async () => {
    get.mockResolvedValueOnce({
      data: { ...PAGE.data[0], doi: 'javascript:alert(1)', keywords: ['santé', 3], license: 'CC BY 4.0', description: '<p>x</p>' },
    })
    const detail = await fetchPublication('a/../admin', 'fr')
    expect(get).toHaveBeenCalledWith('/publications/a%2F..%2Fadmin', expect.anything())
    expect(detail).toMatchObject({ doi: null, keywords: ['santé'], license: 'CC BY 4.0', description: '<p>x</p>' })

    get.mockRejectedValueOnce(Object.assign(new Error('404'), { response: { status: 404 } }))
    await expect(fetchPublication('inconnue', 'fr')).rejects.toBeInstanceOf(ContentNotFoundError)
  })
})
