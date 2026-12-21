import i18n from '../../i18n/index.js'
import { filtersToSearch, pageNumbers, readFilters } from './publication-filters.js'
import { doiHref, formatFileSize, formatPublicationDate } from './publication-format.js'

const params = (search) => new URLSearchParams(search)

describe('filtres du catalogue dans l’URL', () => {
  it('lit les filtres valides', () => {
    expect(readFilters(params('category=study&year=2025&q=%20sant%C3%A9%20&page=2'))).toEqual({
      category: 'study',
      year: 2025,
      q: 'santé',
      page: 2,
    })
  })

  it('ignore les valeurs invalides au lieu de les envoyer à l’API', () => {
    expect(readFilters(params(`category=svg&year=abc&page=-1&q=${'a'.repeat(150)}`))).toEqual({
      category: null,
      year: null,
      q: 'a'.repeat(100),
      page: 1,
    })
    expect(readFilters(params('year=1800&page=1.5')).year).toBeNull()
  })

  it('écrit une chaîne de requête sans les valeurs par défaut', () => {
    expect(filtersToSearch({ category: null, year: null, q: '', page: 1 })).toBe('')
    expect(filtersToSearch({ category: 'study', year: 2024, q: 'a&b', page: 3 })).toBe('?category=study&year=2024&q=a%26b&page=3')
  })

  it('numéros de page : tous jusqu’à 7, sinon fenêtre avec ellipses', () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3])
    expect(pageNumbers(5, 10)).toEqual([1, '…', 4, 5, 6, '…', 10])
    expect(pageNumbers(1, 10)).toEqual([1, 2, '…', 10])
  })
})

describe('mise en forme', () => {
  const tr = (lng) => i18n.getFixedT(lng)

  it('date : mois traduit et année, sans décalage de fuseau', () => {
    expect(formatPublicationDate('2025-03-01', tr('fr'))).toBe('Mars 2025')
    expect(formatPublicationDate('2025-12-31', tr('fr'))).toBe('Décembre 2025')
    expect(formatPublicationDate(null, tr('fr'))).toBeNull()
    expect(formatPublicationDate('2025-08-01', tr('ht'))).toBe('Out 2025')
    expect(formatPublicationDate('2025-08-01', tr('es'))).toBe('Agosto 2025')
    expect(formatPublicationDate('2025-08-01', tr('en'))).toBe('August 2025')
  })

  it('taille du fichier en Ko ou Mo', () => {
    expect(formatFileSize(245000, tr('fr'), 'fr')).toBe('239 Ko')
    expect(formatFileSize(5 * 1024 * 1024 + 300000, tr('fr'), 'fr')).toBe('5,3 Mo')
    expect(formatFileSize(null, tr('fr'), 'fr')).toBeNull()
    expect(formatFileSize(5 * 1024 * 1024 + 300000, tr('en'), 'en')).toBe('5.3 MB')
    expect(formatFileSize(5 * 1024 * 1024 + 300000, tr('es'), 'es')).toBe('5,3 MB')
    expect(formatFileSize(5 * 1024 * 1024 + 300000, tr('ht'), 'ht')).toBe('5,3 Mo')
  })

  it('lien DOI encodé vers doi.org', () => {
    expect(doiHref('10.1234/abc def"<x>')).toBe('https://doi.org/10.1234/abc%20def%22%3Cx%3E')
  })
})
