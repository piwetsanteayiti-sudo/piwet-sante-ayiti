import { screen, within } from '@testing-library/react'
import {
  ContentNotFoundError,
  fetchExpertiseList,
  fetchFounder,
  fetchNews,
  fetchNewsList,
  fetchPage,
  fetchPublications,
} from '../services/api/content.js'
import { renderAt } from '../test/render.jsx'
import HomePage from './HomePage.jsx'
import NewsDetailPage from './NewsDetailPage.jsx'
import NewsPage from './NewsPage.jsx'

vi.mock('../services/api/content.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchNewsList: vi.fn(),
  fetchNews: vi.fn(),
  fetchPage: vi.fn(),
  fetchFounder: vi.fn(),
  fetchExpertiseList: vi.fn(),
  fetchPublications: vi.fn(),
}))

const item = (slug, title, extra = {}) => ({
  slug,
  publishedAt: '2026-03-02T15:00:00.000Z',
  title,
  summary: `${title} : résumé`,
  cover: null,
  locale: 'fr',
  fallback: false,
  ...extra,
})

const page = (items, meta = {}) => ({ items, meta: { page: 1, limit: 9, total: items.length, totalPages: 1, ...meta } })

beforeEach(() => {
  vi.resetAllMocks()
})

// =============================================================================
describe('NewsPage (§ 10.1)', () => {
  it('liste les actualités : date, titre (lien), résumé, « Lire la suite » au nom complet', async () => {
    fetchNewsList.mockResolvedValue(
      page([
        item('atelier', 'Atelier de formation', {
          cover: { url: 'https://projet.supabase.co/storage/v1/object/public/public-site-media/images/a.webp', alt: 'Atelier' },
        }),
        item('lancement', 'Lancement du site', { publishedAt: '2026-01-01T12:00:00.000Z' }),
      ]),
    )
    renderAt('/fr/actualites', <NewsPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Actualités' })).toBeTruthy()
    const links = await screen.findAllByRole('link', { name: /Atelier de formation|Lancement du site/ })
    expect(links.map((l) => l.getAttribute('href'))).toContain('/fr/actualites/atelier')
    expect(screen.getByText('2 mars 2026').closest('time').getAttribute('datetime')).toBe('2026-03-02')
    expect(screen.getByText('1er janvier 2026')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Lire la suite : Atelier de formation' }).getAttribute('href')).toBe('/fr/actualites/atelier')
    expect(screen.getByText('2 actualité(s) affichée(s) sur 2')).toBeTruthy()
    // Couverture décorative (le titre suit) : alt vide.
    expect(document.querySelector('.news-card__cover img').getAttribute('alt')).toBe('')
    expect(screen.queryByRole('navigation', { name: 'Pagination des actualités' })).toBeNull()
    expect(fetchNewsList).toHaveBeenCalledWith({ locale: 'fr', page: 1, limit: 9 }, expect.anything())
  })

  it('pagination : page lue dans l’URL, liens numérotés', async () => {
    fetchNewsList.mockResolvedValue(page([item('a', 'Dixième actualité')], { page: 2, total: 10, totalPages: 2 }))
    renderAt('/fr/actualites?page=2', <NewsPage />)
    const nav = await screen.findByRole('navigation', { name: 'Pagination des actualités' })
    expect(within(nav).getByRole('link', { name: 'Page 2' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link', { name: 'Page 1' }).getAttribute('href')).toBe('/fr/actualites')
    expect(fetchNewsList).toHaveBeenCalledWith({ locale: 'fr', page: 2, limit: 9 }, expect.anything())
  })

  it('aucune actualité publiée : état vide, sans compteur ni pagination', async () => {
    fetchNewsList.mockResolvedValue(page([]))
    renderAt('/fr/actualites', <NewsPage />)
    expect(await screen.findByText('Aucune actualité n’est disponible pour le moment.'.replace('’', "'"))).toBeTruthy()
    expect(screen.queryByText(/affichée\(s\)/)).toBeNull()
  })

  it('API indisponible : message d’erreur et bouton « Réessayer »', async () => {
    fetchNewsList.mockRejectedValue(new Error('réseau'))
    renderAt('/fr/actualites', <NewsPage />)
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it.each([
    ['ht', '2 mas 2026', '1ye janvye 2026', 'Li rès la : Atelier de formation'],
    ['es', '2 de marzo de 2026', '1 de enero de 2026', 'Leer más: Atelier de formation'],
    ['en', 'March 2, 2026', 'January 1, 2026', 'Read more: Atelier de formation'],
  ])('dates et libellés traduits (%s)', async (locale, date, firstDay, readLabel) => {
    fetchNewsList.mockResolvedValue(
      page([item('a', 'Atelier de formation'), item('b', 'Lancement', { publishedAt: '2026-01-01T12:00:00.000Z' })]),
    )
    renderAt(`/${locale}/actualites`, <NewsPage />)
    expect(await screen.findByText(date)).toBeTruthy()
    expect(screen.getByText(firstDay)).toBeTruthy()
    expect(screen.getByRole('link', { name: readLabel })).toBeTruthy()
  })

  it('texte en repli : marqué lang="fr" sur une page créole', async () => {
    fetchNewsList.mockResolvedValue(page([item('a', 'Atelier de formation', { fallback: true })]))
    renderAt('/ht/actualites', <NewsPage />)
    const heading = await screen.findByRole('heading', { level: 2, name: 'Atelier de formation' })
    expect(heading.getAttribute('lang')).toBe('fr')
  })
})

// =============================================================================
describe('NewsDetailPage (§ 10.1)', () => {
  it('fiche : date, titre, résumé, corps assaini, liens de partage, titre de la page', async () => {
    fetchNews.mockResolvedValue({
      ...item('atelier', 'Atelier de formation', {
        cover: { url: 'https://projet.supabase.co/storage/v1/object/public/public-site-media/images/a.webp', alt: 'Participants à l’atelier' },
      }),
      body: '<p>Compte rendu</p><script>window.__xss = 1</script><img src="x" onerror="window.__xss = 2">',
      seoTitle: 'Atelier | PIWÈT',
      seoDescription: null,
    })
    renderAt('/fr/actualites/atelier', <NewsDetailPage />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Atelier de formation' })).toBeTruthy()
    expect(screen.getByText('2 mars 2026')).toBeTruthy()
    expect(screen.getByText('Compte rendu')).toBeTruthy()
    expect(document.querySelector('.rich-text script, .rich-text [onerror]')).toBeNull()
    expect(window.__xss).toBeUndefined()
    expect(screen.getByRole('img', { name: 'Participants à l’atelier' }).getAttribute('fetchpriority')).toBe('high')
    expect(document.title).toBe('Atelier | PIWÈT | PIWÈT SANTE AYITI')
    // Partage (M9) : article, couverture et date de publication dans les métadonnées.
    const og = (name) => document.head.querySelector(`meta[property="${name}"]`)?.getAttribute('content')
    expect(og('og:type')).toBe('article')
    expect(og('og:image')).toBe('https://projet.supabase.co/storage/v1/object/public/public-site-media/images/a.webp')
    expect(og('og:image:alt')).toBe('Participants à l’atelier')
    expect(og('article:published_time')).toBe('2026-03-02T15:00:00.000Z')
    expect(document.head.querySelector('meta[name="description"]').getAttribute('content')).toBe('Atelier de formation : résumé')

    const share = screen.getByRole('region', { name: 'Partager cette actualité' })
    const links = within(share).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Facebook', 'LinkedIn', 'WhatsApp', 'X'])
    expect(links[0].getAttribute('aria-label')).toBe('Partager sur Facebook (nouvel onglet)')
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\//)
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toBe('noopener noreferrer')
      expect(link.getAttribute('href')).toContain(encodeURIComponent('/fr/actualites/atelier'))
    }
    expect(screen.getAllByRole('link', { name: 'Voir toutes les actualités' }).at(-1).getAttribute('href')).toBe('/fr/actualites')
  })

  it('actualité absente, non publiée ou programmée (404) : message et retour à la liste', async () => {
    fetchNews.mockRejectedValue(new ContentNotFoundError('/news/x'))
    renderAt('/fr/actualites/inconnue', <NewsDetailPage />)
    expect(await screen.findByText("Cette actualité n'existe pas ou n'est pas encore publiée.")).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Actualité' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Partager cette actualité' })).toBeNull()
    expect(document.head.querySelector('meta[name="robots"]').getAttribute('content')).toBe('noindex, follow')
  })
})

// =============================================================================
describe('HomePage : actualités récentes (M4)', () => {
  beforeEach(() => {
    fetchPage.mockRejectedValue(new ContentNotFoundError('/pages/accueil'))
    fetchFounder.mockRejectedValue(new ContentNotFoundError('/founder'))
    fetchExpertiseList.mockResolvedValue([])
    fetchPublications.mockResolvedValue({ items: [], meta: { page: 1, limit: 3, total: 0, totalPages: 0 }, facets: { categories: [], years: [], total: 0 } })
  })

  it('les trois dernières actualités, avec un lien vers la liste', async () => {
    fetchNewsList.mockResolvedValue(page([item('a', 'Première'), item('b', 'Deuxième'), item('c', 'Troisième')]))
    renderAt('/fr', <HomePage />)
    const section = await screen.findByRole('region', { name: 'Actualités récentes' })
    expect(within(section).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Première', 'Deuxième', 'Troisième'])
    expect(within(section).getByRole('link', { name: 'Voir toutes les actualités' }).getAttribute('href')).toBe('/fr/actualites')
    expect(fetchNewsList).toHaveBeenCalledWith({ locale: 'fr', limit: 3 }, expect.anything())
  })

  it('aucune actualité publiée ou API indisponible : section absente', async () => {
    fetchNewsList.mockResolvedValue(page([]))
    const { unmount } = renderAt('/fr', <HomePage />)
    await screen.findByRole('region', { name: 'Publications récentes' })
    expect(screen.queryByRole('region', { name: 'Actualités récentes' })).toBeNull()
    unmount()

    fetchNewsList.mockRejectedValue(new Error('réseau'))
    renderAt('/fr', <HomePage />)
    await screen.findByRole('region', { name: 'Publications récentes' })
    expect(screen.queryByRole('region', { name: 'Actualités récentes' })).toBeNull()
  })
})
