import { apiListParams, paginateLocally, readListParams, toSearchParams } from './list-params.js'
import { resourceByKey } from './resources.js'

const pages = resourceByKey('pages')

describe('paramètres de liste', () => {
  it('ignore les valeurs invalides de l’URL', () => {
    const params = readListParams(new URLSearchParams('page=0&status=supprime&sort=password&order=up&q=' + 'x'.repeat(150)), pages)
    expect(params).toEqual({ page: 1, q: 'x'.repeat(100), status: '', sort: '', order: '' })
  })

  it('transmet seulement les paramètres renseignés, limit 20', () => {
    const params = readListParams(new URLSearchParams('page=2&q=apropos&status=draft&sort=slug&order=desc'), pages)
    expect(apiListParams(params)).toEqual({ page: 2, limit: 20, q: 'apropos', status: 'draft', sort: 'slug', order: 'desc' })
    expect(apiListParams(readListParams(new URLSearchParams(''), pages))).toEqual({ page: 1, limit: 20 })
    expect(toSearchParams({ page: 1, q: '', status: 'draft', sort: '', order: '' }).toString()).toBe('status=draft')
  })

  it('tri refusé s’il n’est pas proposé pour ce contenu', () => {
    expect(readListParams(new URLSearchParams('sort=publication_date'), pages).sort).toBe('')
  })

  it('pagination locale (vue À propos) : filtre, recherche, tri', () => {
    const items = [
      { id: '1', code: 'equite', status: 'published', sortOrder: 2 },
      { id: '2', code: 'ethique', status: 'draft', sortOrder: 1 },
      { id: '3', code: 'qualite', status: 'published', sortOrder: 3 },
    ]
    const base = { page: 1, q: '', status: '', sort: '', order: '' }
    expect(paginateLocally(items, base, 'code').data.map((i) => i.id)).toEqual(['2', '1', '3'])
    expect(paginateLocally(items, { ...base, status: 'published', order: 'desc' }, 'code').data.map((i) => i.id)).toEqual(['3', '1'])
    expect(paginateLocally(items, { ...base, q: 'QUAL' }, 'code').meta.total).toBe(1)
  })
})
