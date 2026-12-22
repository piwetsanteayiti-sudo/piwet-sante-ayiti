import { buildData, clientBuildData, routeEntry, routeLocale } from './prerender.js'

describe('données du build (M9)', () => {
  it('buildData : données, ou null en cas d’erreur', async () => {
    await expect(buildData(async () => ({ a: 1 }))).resolves.toEqual({ data: { a: 1 } })
    await expect(buildData(async () => { throw new Error('API absente') })).resolves.toEqual({ data: null })
  })

  it('routeLocale et routeEntry : langue et slug valides seulement', () => {
    expect(routeLocale({ lang: 'ht' })).toBe('ht')
    expect(routeLocale({ lang: 'de' })).toBeNull()
    expect(routeEntry({ lang: 'fr', slug: 'sante-publique' })).toEqual({ locale: 'fr', slug: 'sante-publique' })
    for (const slug of ['-reserve', '../admin', 'Sante', '', undefined]) {
      expect(routeEntry({ lang: 'fr', slug })).toBeNull()
    }
    expect(routeEntry({ lang: 'xx', slug: 'ok' })).toBeNull()
  })

  it('clientBuildData : données du fichier .data, ou null si la page n’a pas été pré-rendue', async () => {
    await expect(clientBuildData({ serverLoader: async () => ({ data: 1 }) })).resolves.toEqual({ data: 1 })
    await expect(clientBuildData({ serverLoader: async () => { throw new Error('404') } })).resolves.toEqual({ data: null })
  })
})

describe('loader des pages (M9)', () => {
  it('fiche de réserve ou langue invalide : aucun appel à l’API', async () => {
    const { loader } = await import('../../pages/ExpertiseDetailPage.jsx')
    expect(await loader({ params: { lang: 'fr', slug: '-reserve' } })).toEqual({ data: null })
    expect(await loader({ params: { lang: 'de', slug: 'sante-publique' } })).toEqual({ data: null })
  })
})
