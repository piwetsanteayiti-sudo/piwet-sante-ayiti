import { dateParts, formatNewsDate, newsDateTime, readNewsPage, shareLinks } from './news-format.js'

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const t = (key, values) => {
  if (key === 'date.monthsInDate') return MONTHS
  if (key === 'date.firstDay') return '1er'
  if (key === 'date.full') return `${values.day} ${values.month} ${values.year}`
  return key
}

describe('date des actualités (fuseau d’Haïti)', () => {
  it('affiche le jour en Haïti, pas en UTC', () => {
    // 03:00 UTC le 21 = 22:00 la veille à Port-au-Prince (UTC−5 en décembre).
    expect(dateParts('2026-12-21T03:00:00.000Z')).toEqual({ day: 20, month: 12, year: 2026 })
    expect(formatNewsDate('2026-12-21T03:00:00.000Z', t)).toBe('20 décembre 2026')
    expect(newsDateTime('2026-12-21T03:00:00.000Z')).toBe('2026-12-20')
  })

  it('« 1er » pour le premier du mois ; date invalide → null', () => {
    expect(formatNewsDate('2026-03-01T15:00:00Z', t)).toBe('1er mars 2026')
    expect(formatNewsDate('pas une date', t)).toBeNull()
    expect(newsDateTime('pas une date')).toBeUndefined()
  })
})

describe('liens de partage', () => {
  it('quatre liens https, URL et titre encodés', () => {
    const links = shareLinks('https://piwet.ht/fr/actualites/a-b', 'Santé & formation ?')
    expect(links.map((l) => l.network)).toEqual(['facebook', 'linkedin', 'whatsapp', 'x'])
    for (const link of links) expect(new URL(link.href).protocol).toBe('https:')
    expect(links[0].href).toBe('https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fpiwet.ht%2Ffr%2Factualites%2Fa-b')
    expect(links[2].href).toBe('https://wa.me/?text=Sant%C3%A9%20%26%20formation%20%3F%20https%3A%2F%2Fpiwet.ht%2Ffr%2Factualites%2Fa-b')
    expect(links[3].href).toContain('&text=Sant%C3%A9%20%26%20formation%20%3F')
  })
})

describe('page demandée', () => {
  it.each([
    ['', 1],
    ['page=2', 2],
    ['page=0', 1],
    ['page=-3', 1],
    ['page=1.5', 1],
    ['page=abc', 1],
    ['page=1001', 1],
  ])('?%s → %i', (search, expected) => {
    expect(readNewsPage(new URLSearchParams(search))).toBe(expected)
  })
})
