import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchSearch } from '../services/api/content.js'
import { renderAt } from '../test/render.jsx'
import SearchPage from './SearchPage.jsx'

vi.mock('../services/api/content.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSearch: vi.fn(),
}))

const result = (type, slug, title, extra = {}) => ({
  type,
  slug,
  pageType: null,
  title,
  excerpt: `${title} : extrait sur la santé`,
  locale: 'fr',
  fallback: false,
  ...extra,
})
const counts = (values = {}) => ({ page: 0, expertise: 0, service: 0, publication: 0, news: 0, ...values })
const page = (items, extra = {}) => ({
  items,
  meta: { page: 1, limit: 10, total: items.length, totalPages: 1 },
  counts: counts({ expertise: items.length }),
  ...extra,
})

beforeEach(() => {
  vi.resetAllMocks()
})

describe('SearchPage (§ 10.2)', () => {
  it('sans saisie : invite à chercher, sans appeler l’API, page non indexée', async () => {
    renderAt('/fr/rechercher', <SearchPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Rechercher sur le site' })).toBeTruthy()
    expect(await screen.findByText('Saisissez un mot-clé pour lancer la recherche.')).toBeTruthy()
    expect(fetchSearch).not.toHaveBeenCalled()
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe('noindex, follow')
  })

  it('saisie d’un caractère : consigne, sans appel', async () => {
    renderAt('/fr/rechercher?q=a', <SearchPage />)
    expect(await screen.findByText('Saisissez au moins 2 caractères.')).toBeTruthy()
    expect(fetchSearch).not.toHaveBeenCalled()
  })

  it('affiche type, titre (lien), extrait surligné, nombre de résultats et filtres', async () => {
    fetchSearch.mockResolvedValue({
      items: [
        result('expertise', 'sante-publique', 'Santé publique'),
        result('page', 'mission', 'Notre mission', { pageType: 'about_section' }),
        result('news', 'atelier', 'Atelier santé'),
      ],
      meta: { page: 1, limit: 10, total: 3, totalPages: 1 },
      counts: counts({ expertise: 1, page: 1, news: 1 }),
    })
    renderAt('/fr/rechercher?q=sant%C3%A9', <SearchPage />)

    const link = await screen.findByRole('link', { name: 'Santé publique' })
    expect(link.getAttribute('href')).toBe('/fr/expertise/sante-publique')
    expect(screen.getByRole('link', { name: 'Notre mission' }).getAttribute('href')).toBe('/fr/a-propos#apropos-mission')
    expect(screen.getByRole('link', { name: 'Atelier santé' }).getAttribute('href')).toBe('/fr/actualites/atelier')
    expect(screen.getByText('3 résultat(s) pour « santé »')).toBeTruthy()
    expect(screen.getAllByText('Domaine d\'expertise').length).toBe(1)
    expect(within(link).getByText('Santé').tagName).toBe('MARK')

    const filters = screen.getByRole('navigation', { name: 'Filtrer par type de contenu' })
    const tabs = within(filters).getAllByRole('link')
    expect(tabs.map((a) => a.textContent)).toEqual(['Tout (3)', 'Pages (1)', 'Domaines d\'expertise (1)', 'Actualités (1)'])
    expect(tabs[0].getAttribute('aria-current')).toBe('page')
    expect(tabs[3].getAttribute('href')).toBe('/fr/rechercher?q=sant%C3%A9&type=news')
    expect(screen.getByRole('searchbox').value).toBe('santé')
    expect(fetchSearch).toHaveBeenCalledWith({ q: 'santé', locale: 'fr', type: null, page: 1, limit: 10 }, expect.anything())
  })

  it('lit type et page dans l’URL ; la pagination garde la saisie et le type', async () => {
    fetchSearch.mockResolvedValue(
      page([result('service', 'formation', 'Formation')], {
        meta: { page: 2, limit: 10, total: 12, totalPages: 2 },
        counts: counts({ service: 12 }),
      }),
    )
    renderAt('/fr/rechercher?q=sante&type=service&page=2', <SearchPage />)
    await screen.findByRole('link', { name: 'Formation' })
    expect(fetchSearch).toHaveBeenCalledWith({ q: 'sante', locale: 'fr', type: 'service', page: 2, limit: 10 }, expect.anything())
    const pager = screen.getByRole('navigation', { name: 'Pagination des résultats' })
    expect(within(pager).getByRole('link', { name: /Précédent/ }).getAttribute('href')).toBe('/fr/rechercher?q=sante&type=service')
    const service = within(screen.getByRole('navigation', { name: 'Filtrer par type de contenu' })).getByRole('link', { name: /Services/ })
    expect(service.getAttribute('aria-current')).toBe('page')
  })

  it('aucun résultat : message dédié, sans filtres', async () => {
    fetchSearch.mockResolvedValue(page([], { counts: counts() }))
    renderAt('/fr/rechercher?q=paludisme', <SearchPage />)
    expect(await screen.findByText(/Aucun résultat/)).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Filtrer par type de contenu' })).toBeNull()
  })

  it('limite de débit (429) : message dédié ; autre erreur : relance possible', async () => {
    fetchSearch.mockRejectedValueOnce(Object.assign(new Error('429'), { response: { status: 429 } }))
    const { unmount } = renderAt('/fr/rechercher?q=sante', <SearchPage />)
    expect(await screen.findByText('Trop de recherches en peu de temps. Réessayez dans une minute.')).toBeTruthy()
    unmount()

    const user = userEvent.setup()
    fetchSearch.mockRejectedValueOnce(new Error('réseau'))
    fetchSearch.mockResolvedValueOnce(page([result('expertise', 'sante-publique', 'Santé publique')]))
    renderAt('/fr/rechercher?q=sante', <SearchPage />)
    await user.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('link', { name: 'Santé publique' })).toBeTruthy()
    expect(fetchSearch).toHaveBeenCalledTimes(3)
  })

  it('affiche les textes reçus comme du texte et marque la langue d’un repli', async () => {
    fetchSearch.mockResolvedValue(
      page([
        result('news', 'piege', '<img src=x onerror=alert(1)>', { excerpt: '<script>alert(1)</script>', locale: 'fr', fallback: true }),
        result('news', '../admin', 'Slug piégé'),
      ]),
    )
    renderAt('/ht/rechercher?q=sante', <SearchPage />)
    const link = await screen.findByRole('link', { name: '<img src=x onerror=alert(1)>' })
    expect(document.querySelector('.search-results img, .search-results script')).toBeNull()
    expect(link.closest('li').getAttribute('lang')).toBe('fr')
    expect(screen.queryByText('Slug piégé')).toBeNull()
  })

  it('le formulaire relance la recherche (page 1, sans type) ou affiche une consigne', async () => {
    const user = userEvent.setup()
    fetchSearch.mockResolvedValue(page([result('expertise', 'sante-publique', 'Santé publique')]))
    const { router } = renderAt('/fr/rechercher?q=sante&type=news&page=2', <SearchPage />)
    const input = await screen.findByRole('searchbox')
    await user.clear(input)
    await user.type(input, 'x')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    expect(screen.getByRole('alert').textContent).toBe('Saisissez au moins 2 caractères.')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(router.state.location.search).toBe('?q=sante&type=news&page=2')

    await user.type(input, '  qualité   des soins ')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    expect(router.state.location.pathname).toBe('/fr/rechercher')
    expect(router.state.location.search).toBe('?q=x+qualit%C3%A9+des+soins')
  })
})
