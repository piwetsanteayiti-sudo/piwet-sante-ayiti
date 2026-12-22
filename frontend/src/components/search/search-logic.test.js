import {
  highlightParts,
  isSearchable,
  normalizeQuery,
  queryTerms,
  readSearchParams,
  resultPath,
  searchHref,
  searchToQuery,
} from './search-logic.js'

const params = (query) => new URLSearchParams(query)

describe('recherche globale : logique (M6)', () => {
  it('normalise la saisie comme l’API (blancs, bords, 100 caractères)', () => {
    expect(normalizeQuery('  santé \t  publique \n')).toBe('santé publique')
    expect(normalizeQuery(null)).toBe('')
    expect(normalizeQuery('x'.repeat(150))).toHaveLength(100)
    expect(normalizeQuery(`${'x'.repeat(99)}   y`)).toBe('x'.repeat(99))
  })

  it('n’envoie que 2 caractères au moins, sans caractère de contrôle', () => {
    expect(isSearchable('sa')).toBe(true)
    expect(isSearchable('s')).toBe(false)
    expect(isSearchable('')).toBe(false)
    expect(isSearchable('sa\u0000nte')).toBe(false)
  })

  it('lit q, type et page dans l’URL ; une valeur invalide est ignorée', () => {
    expect(readSearchParams(params('q=%20sant%C3%A9%20&type=news&page=3'))).toEqual({ q: 'santé', type: 'news', page: 3 })
    expect(readSearchParams(params('q=a&type=membre&page=0'))).toEqual({ q: 'a', type: null, page: 1 })
    expect(readSearchParams(params('page=1001'))).toEqual({ q: '', type: null, page: 1 })
    expect(readSearchParams(params('page=2.5')).page).toBe(1)
  })

  it('construit la chaîne de requête et le lien de la page de résultats', () => {
    expect(searchToQuery({ q: 'santé publique', type: 'service', page: 2 })).toBe('?q=sant%C3%A9+publique&type=service&page=2')
    expect(searchToQuery({ q: 'x', type: null, page: 1 })).toBe('?q=x')
    expect(searchToQuery({})).toBe('')
    expect(searchHref('ht', '  rechèch ')).toBe('/ht/rechercher?q=rech%C3%A8ch')
    expect(searchHref('fr', '')).toBe('/fr/rechercher')
  })

  it('donne la destination de chaque type à partir d’un slug vérifié', () => {
    expect(resultPath('fr', { type: 'page', slug: 'accueil', pageType: 'home' })).toBe('/fr')
    expect(resultPath('fr', { type: 'page', slug: 'a-propos', pageType: 'about' })).toBe('/fr/a-propos')
    expect(resultPath('ht', { type: 'page', slug: 'mission', pageType: 'about_section' })).toBe('/ht/a-propos#apropos-mission')
    expect(resultPath('fr', { type: 'expertise', slug: 'sante-publique' })).toBe('/fr/expertise/sante-publique')
    expect(resultPath('es', { type: 'service', slug: 'formation' })).toBe('/es/services/formation')
    expect(resultPath('en', { type: 'publication', slug: 'rapport-2025' })).toBe('/en/publications/rapport-2025')
    expect(resultPath('fr', { type: 'news', slug: 'atelier' })).toBe('/fr/actualites/atelier')
  })

  it('refuse un slug ou un type inattendu (aucun lien construit)', () => {
    expect(resultPath('fr', { type: 'news', slug: '../admin' })).toBeNull()
    expect(resultPath('fr', { type: 'news', slug: 'javascript:alert(1)' })).toBeNull()
    expect(resultPath('fr', { type: 'news', slug: 'https://exemple.org' })).toBeNull()
    expect(resultPath('fr', { type: 'membre', slug: 'x' })).toBeNull()
    expect(resultPath('fr', { type: 'page', slug: 'page-libre', pageType: 'standard' })).toBeNull()
    expect(resultPath('fr', null)).toBeNull()
  })

  it('extrait les mots à repérer : sans accents, sans exclusions ni guillemets, plus longs d’abord', () => {
    expect(queryTerms('"Santé publique" -vaccin or a')).toEqual(['publique', 'sante'])
    expect(queryTerms('')).toEqual([])
  })

  it('repère les mots sans tenir compte des accents ni de la casse, en gardant le texte d’origine', () => {
    expect(highlightParts('La SANTÉ publique et la sante', 'santé')).toEqual([
      { text: 'La ', match: false },
      { text: 'SANTÉ', match: true },
      { text: ' publique et la ', match: false },
      { text: 'sante', match: true },
    ])
    expect(highlightParts('Rechèch syantifik', 'rechech')).toEqual([
      { text: 'Rechèch', match: true },
      { text: ' syantifik', match: false },
    ])
    // Accents décomposés (NFD) et caractères hors plan de base : indices conservés.
    expect(highlightParts('e\u0301tude 😀 sante', 'etude sante').map((p) => p.text).join('')).toBe('e\u0301tude 😀 sante')
    expect(highlightParts('e\u0301tude 😀 sante', 'etude sante').filter((p) => p.match).map((p) => p.text)).toEqual(['e\u0301tude', 'sante'])
  })

  it('ne marque rien sans mot utile et rend une liste vide pour un texte vide', () => {
    expect(highlightParts('<b>texte</b>', 'x')).toEqual([{ text: '<b>texte</b>', match: false }])
    expect(highlightParts('', 'sante')).toEqual([])
    expect(highlightParts(null, 'sante')).toEqual([])
  })
})
