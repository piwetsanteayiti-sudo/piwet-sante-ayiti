import { CONTENT_SEGMENTS, PLACEHOLDER_SLUG, contentPaths, contentSlugs } from '../../../scripts/prerender-paths.mjs'

const json = (body, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(body) })
const list = (slugs, meta = { page: 1, totalPages: 1 }) => ({ data: slugs.map((slug) => ({ slug })), meta })

describe('fiches à pré-rendre (M9)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sans API : une fiche de réserve par type, aucun appel', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(await contentPaths(undefined)).toEqual(CONTENT_SEGMENTS.map((s) => `/fr/${s}/${PLACEHOLDER_SLUG}`))
    expect(await contentSlugs('ftp://x')).toEqual({})
    expect(fetch).not.toHaveBeenCalled()
  })

  it('lit les slugs publiés (listes paginées comprises) et écarte les slugs invalides', async () => {
    const fetch = vi.fn((url) => {
      if (url.includes('/expertise?')) return json([{ slug: 'sante-publique' }, { slug: '../admin' }, { slug: 'sante-publique' }])
      if (url.includes('/services?')) return json([], false)
      if (url.includes('/publications?') && url.includes('page=1&')) return json(list([], { page: 1, totalPages: 2 }))
      if (url.includes('/publications?') && url.includes('page=1')) return json(list(['rapport-a'], { page: 1, totalPages: 2 }))
      if (url.includes('/publications?') && url.includes('page=2')) return json(list(['rapport-b'], { page: 2, totalPages: 2 }))
      if (url.includes('/news?')) return json(list(['atelier']))
      return json(null, false)
    })
    vi.stubGlobal('fetch', fetch)
    const slugs = await contentSlugs('https://api.exemple.org/api/v1/')
    expect(slugs).toEqual({ expertise: ['sante-publique'], services: [], publications: ['rapport-a', 'rapport-b'], actualites: ['atelier'] })
    expect(fetch.mock.calls.every(([url]) => url.startsWith('https://api.exemple.org/api/v1/') && !url.includes('//expertise'))).toBe(true)

    const paths = await contentPaths('https://api.exemple.org/api/v1')
    expect(paths).toContain('/ht/expertise/sante-publique')
    expect(paths).toContain('/en/actualites/atelier')
    expect(paths).toContain(`/fr/services/${PLACEHOLDER_SLUG}`)
    expect(paths.filter((p) => p.includes('expertise'))).toHaveLength(4)
  })

  it('API en panne : liste vide, le build continue', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('ECONNREFUSED'))))
    expect(await contentSlugs('http://localhost:3999/api/v1')).toEqual({ expertise: [], services: [], publications: [], actualites: [] })
  })
})
