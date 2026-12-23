import { localizedPath, telHref } from '../config/site.js'
import { flattenNavigation, navigationHref, normalizePath, staticNavigation, switchLocalePath } from './navigation.js'

describe('switchLocalePath (le changement de langue conserve la page, § 10.4)', () => {
  it.each([
    ['/ht/recherche', 'fr', '/fr/recherche'],
    ['/ht/publications/mon-article/', 'en', '/en/publications/mon-article'],
    ['/fr', 'es', '/es'],
  ])('%s → %s', (pathname, locale, expected) => {
    expect(switchLocalePath(pathname, '', '', locale)).toBe(expected)
  })

  it('garde les paramètres de requête et l’ancre', () => {
    expect(switchLocalePath('/fr/publications', '?page=2', '#liste', 'ht')).toBe(
      '/ht/publications?page=2#liste',
    )
  })
})

describe('chemins', () => {
  it('normalise sans « / » final, sauf la racine', () => {
    expect(normalizePath('/fr/contact/')).toBe('/fr/contact')
    expect(normalizePath('/')).toBe('/')
  })

  it('localise une route de l’API', () => {
    expect(navigationHref('ht', '/')).toBe('/ht')
    expect(navigationHref('fr', '/a-propos')).toBe('/fr/a-propos')
    expect(localizedPath('en', 'contact')).toBe('/en/contact')
  })

  it('fabrique un lien tel: avec « + » et les chiffres seulement', () => {
    expect(telHref('+(509) 33 84 6346')).toBe('tel:+50933846346')
    expect(telHref('+1 (912) 915 1830')).toBe('tel:+19129151830')
  })
})

describe('menu statique (maquette : 7 rubriques)', () => {
  const t = (key) => ({ res: key, usedLng: 'fr' })

  it('regroupe les pages comme les migrations 0014 et 0015, routes séparées', () => {
    const menu = staticNavigation(t)
    expect(menu.map((item) => item.route ?? item.label)).toEqual([
      '/',
      'navGroups.about',
      '/expertise',
      '/services',
      '/publications',
      'navGroups.partnershipsContact',
      '/actualites',
    ])
    expect(menu[1].children.map((c) => c.route)).toEqual(['/a-propos', '/fondateur'])
    // « Recherche et publications » mène directement au catalogue (page « Recherche » fusionnée).
    expect(menu[4]).toMatchObject({ label: 'navGroups.researchPublications', children: [] })
  })

  it('flattenNavigation déplie les regroupements : les pages du menu', () => {
    expect(flattenNavigation(staticNavigation(t)).map((item) => item.route)).toEqual([
      '/',
      '/a-propos',
      '/fondateur',
      '/expertise',
      '/services',
      '/publications',
      '/partenariats',
      '/contact',
      '/actualites',
    ])
  })
})
