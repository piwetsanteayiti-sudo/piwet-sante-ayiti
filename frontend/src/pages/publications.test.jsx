import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ContentNotFoundError, fetchPublication, fetchPublications } from '../services/api/content.js'
import { renderAt } from '../test/render.jsx'
import PublicationDetailPage from './PublicationDetailPage.jsx'
import PublicationsPage from './PublicationsPage.jsx'
import ResearchPage from './ResearchPage.jsx'

vi.mock('../services/api/content.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchPublications: vi.fn(),
  fetchPublication: vi.fn(),
}))

const PDF_URL = 'https://x.supabase.co/storage/v1/object/public/public-publications/documents/a.pdf'

const item = (slug, title, extra = {}) => ({
  slug,
  type: 'technical-report',
  publicationDate: '2025-03-15',
  authors: 'Équipe PIWÈT',
  title,
  summary: `${title} : résumé`,
  cover: null,
  pdf: { url: PDF_URL, sizeBytes: 245000 },
  locale: 'fr',
  fallback: false,
  ...extra,
})

const FACETS = {
  categories: [
    { value: 'scientific-article', total: 0 },
    { value: 'technical-report', total: 2 },
    { value: 'study', total: 1 },
    { value: 'policy-brief', total: 0 },
    { value: 'guide-tool', total: 0 },
  ],
  years: [
    { value: 2025, total: 2 },
    { value: 2024, total: 1 },
  ],
  total: 3,
}

const page = (items, meta = {}) => ({
  items,
  meta: { page: 1, limit: 6, total: items.length, totalPages: items.length ? 1 : 0, ...meta },
  facets: FACETS,
})

const ITEMS = [
  item('rapport-artibonite', 'Rapport Artibonite'),
  item('etude-2024', 'Étude 2024', { type: 'study', publicationDate: '2024-06-01', pdf: null }),
]

const renderCatalog = (url) =>
  renderAt(url, <PublicationsPage />, { routes: [{ path: '/:lang/publications', element: <PublicationsPage /> }] })
const renderDetail = (url) =>
  renderAt(url, <PublicationDetailPage />, { routes: [{ path: '/:lang/publications/:slug', element: <PublicationDetailPage /> }] })

beforeEach(() => {
  vi.resetAllMocks()
})

describe('PublicationsPage (maquette « Publications »)', () => {
  it('cartes : catégorie, titre lié, date et auteurs, « Lire » et « PDF » nommés pour les lecteurs d’écran', async () => {
    fetchPublications.mockResolvedValue(page(ITEMS))
    renderCatalog('/fr/publications')

    expect(screen.getByRole('heading', { level: 1, name: 'Publications' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Chargement du contenu…')
    const title = await screen.findByRole('link', { name: 'Rapport Artibonite' })
    expect(title.getAttribute('href')).toBe('/fr/publications/rapport-artibonite')
    expect(fetchPublications).toHaveBeenCalledWith(
      { locale: 'fr', category: null, year: null, q: '', page: 1, limit: 6 },
      expect.anything(),
    )

    const card = title.closest('li')
    expect(within(card).getByText('Rapport technique')).toBeTruthy()
    expect(card.querySelector('time').getAttribute('dateTime')).toBe('2025-03-15')
    expect(card.textContent).toContain('Mars 2025 · Équipe PIWÈT')
    expect(within(card).getByRole('link', { name: 'Lire : Rapport Artibonite' }).getAttribute('href')).toBe(
      '/fr/publications/rapport-artibonite',
    )
    const pdf = within(card).getByRole('link', {
      name: 'Télécharger le PDF de « Rapport Artibonite » (239 Ko) (nouvel onglet)',
    })
    expect(pdf.textContent).toContain('PDF')
    expect(pdf.getAttribute('href')).toBe(PDF_URL)
    expect(pdf.getAttribute('target')).toBe('_blank')
    expect(pdf.getAttribute('rel')).toBe('noopener noreferrer')
    expect(card.querySelector('svg').getAttribute('aria-hidden')).toBe('true')

    // Sans PDF publié : pas de bouton PDF.
    const other = screen.getByRole('link', { name: 'Étude 2024' }).closest('li')
    expect(within(other).queryByRole('link', { name: /PDF/ })).toBeNull()
    expect(screen.getByText('2 publication(s) affichée(s) sur 2')).toBeTruthy()
  })

  it('filtres : liens avec compteurs, filtre actif signalé, URL partageable', async () => {
    fetchPublications.mockResolvedValue(page(ITEMS))
    renderCatalog('/fr/publications?category=study&q=sant%C3%A9')
    const filters = await screen.findByRole('complementary', { name: 'Filtrer les publications' })

    expect(fetchPublications).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'study', q: 'santé', page: 1 }),
      expect.anything(),
    )
    const categories = within(within(filters).getByRole('list', { name: 'Catégorie' }))
    const study = categories.getByRole('link', { name: /Étude de recherche/ })
    expect(study.getAttribute('aria-current')).toBe('true')
    expect(study.textContent).toContain('(1)')
    expect(categories.getByRole('link', { name: /Rapport technique/ }).getAttribute('href')).toBe(
      '/fr/publications?category=technical-report&q=sant%C3%A9',
    )
    expect(categories.getByRole('link', { name: /Toutes les publications/ }).getAttribute('href')).toBe(
      '/fr/publications?q=sant%C3%A9',
    )
    const years = within(within(filters).getByRole('list', { name: 'Année de publication' }))
    expect(years.getByRole('link', { name: /2024/ }).getAttribute('href')).toBe('/fr/publications?category=study&year=2024&q=sant%C3%A9')
    expect(within(filters).getByRole('link', { name: /Réinitialiser les filtres/ }).getAttribute('href')).toBe('/fr/publications')
  })

  it('un filtre invalide dans l’URL est ignoré (pas envoyé à l’API)', async () => {
    fetchPublications.mockResolvedValue(page(ITEMS))
    renderCatalog('/fr/publications?category=%3Cscript%3E&year=abc&page=0')
    await screen.findByRole('link', { name: 'Rapport Artibonite' })
    expect(fetchPublications).toHaveBeenCalledWith(
      { locale: 'fr', category: null, year: null, q: '', page: 1, limit: 6 },
      expect.anything(),
    )
  })

  it('recherche : met q dans l’URL, garde la catégorie, revient à la page 1', async () => {
    fetchPublications.mockResolvedValue(page(ITEMS))
    const { router } = renderCatalog('/fr/publications?category=study&page=2')
    await screen.findByRole('link', { name: 'Rapport Artibonite' })

    const user = userEvent.setup()
    const search = screen.getByRole('searchbox', { name: 'Rechercher une publication' })
    await user.type(search, '  choléra  ')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))

    await waitFor(() => expect(router.state.location.search).toBe('?category=study&q=chol%C3%A9ra'))
    await waitFor(() =>
      expect(fetchPublications).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'study', q: 'choléra', page: 1 }),
        expect.anything(),
      ),
    )
    expect(search.getAttribute('maxLength')).toBe('100')
  })

  it('pagination affichée même sur une seule page (maquette), précédent et suivant inactifs', async () => {
    fetchPublications.mockResolvedValue(page(ITEMS))
    renderCatalog('/fr/publications')
    const nav = await screen.findByRole('navigation', { name: 'Pagination des publications' })
    expect(within(nav).getByRole('link', { name: 'Page 1' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).queryByRole('link', { name: '‹ Précédent' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Suivant ›' })).toBeNull()
  })

  it('pagination : page courante signalée, précédent et suivant', async () => {
    fetchPublications.mockResolvedValue(page(ITEMS, { page: 2, total: 14, totalPages: 3 }))
    renderCatalog('/fr/publications?year=2025&page=2')
    const nav = await screen.findByRole('navigation', { name: 'Pagination des publications' })

    expect(within(nav).getByRole('link', { name: 'Page 2' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link', { name: '‹ Précédent' }).getAttribute('href')).toBe('/fr/publications?year=2025')
    expect(within(nav).getByRole('link', { name: 'Suivant ›' }).getAttribute('href')).toBe('/fr/publications?year=2025&page=3')
  })

  it('sans publication : filtres à zéro et recherche (maquette), état vide ; avec filtres sans résultat : message dédié', async () => {
    const none = { ...page([]), facets: { categories: [], years: [], total: 0 } }
    fetchPublications.mockResolvedValueOnce(none)
    const { unmount } = renderCatalog('/fr/publications')
    expect(await screen.findByText("Aucune publication n'est disponible pour le moment.")).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Pagination des publications' })).toBeNull()
    // Filtres affichés avec des compteurs à zéro, recherche disponible, aucun compteur de résultats.
    const filters = screen.getByRole('complementary', { name: 'Filtrer les publications' })
    const categories = within(within(filters).getByRole('list', { name: 'Catégorie' }))
    expect(categories.getAllByRole('link')).toHaveLength(6)
    expect(categories.getByRole('link', { name: /Toutes les publications/ }).textContent).toContain('(0)')
    expect(categories.getByRole('link', { name: /Article scientifique/ }).textContent).toContain('(0)')
    const years = within(within(filters).getByRole('list', { name: 'Année de publication' }))
    expect(years.getAllByRole('link').map((l) => l.textContent)).toEqual(['Toutes(0)'])
    expect(screen.getByRole('searchbox')).toBeTruthy()
    expect(screen.queryByText(/publication\(s\) affichée\(s\)/)).toBeNull()
    unmount()

    fetchPublications.mockResolvedValueOnce(page([]))
    renderCatalog('/fr/publications?q=introuvable')
    expect(await screen.findByText(/Aucune publication ne correspond à ces critères/)).toBeTruthy()
    expect(screen.getByRole('complementary', { name: 'Filtrer les publications' })).toBeTruthy()
    expect(screen.getByRole('searchbox').value).toBe('introuvable')
  })

  it('erreur réseau : message et relance', async () => {
    fetchPublications.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce(page(ITEMS))
    renderCatalog('/fr/publications')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('link', { name: 'Rapport Artibonite' })).toBeTruthy()
  })

  it('texte en repli marqué lang="fr" sur une page créole', async () => {
    fetchPublications.mockResolvedValue(page([item('rapport', 'Rapport', { fallback: true })]))
    renderCatalog('/ht/publications')
    const link = await screen.findByRole('link', { name: 'Rapport' })
    expect(link.closest('h2').getAttribute('lang')).toBe('fr')
    expect(link.getAttribute('href')).toBe('/ht/publications/rapport')
  })
})

describe('PublicationDetailPage', () => {
  const DETAIL = item('rapport-artibonite', 'Rapport Artibonite', {
    description: '<p>Détail<script>alert(1)</script><a href="javascript:x()">lien</a></p>',
    keywords: ['choléra', 'Artibonite'],
    doi: '10.1234/piwet.2025',
    license: 'CC BY 4.0',
    seoTitle: 'Rapport Artibonite — PIWÈT',
    seoDescription: null,
    cover: { url: 'https://x.supabase.co/storage/v1/object/public/public-site-media/images/c.webp', alt: 'Carte du département' },
  })

  it('fiche : fil d’Ariane, métadonnées, description assainie, PDF, DOI, licence', async () => {
    fetchPublication.mockResolvedValue(DETAIL)
    const { container } = renderDetail('/fr/publications/rapport-artibonite')

    expect(await screen.findByRole('heading', { level: 1, name: 'Rapport Artibonite' })).toBeTruthy()
    expect(fetchPublication).toHaveBeenCalledWith('rapport-artibonite', 'fr', expect.anything())
    const crumbs = within(screen.getByRole('navigation', { name: "Fil d'Ariane" }))
    expect(crumbs.getByRole('link', { name: 'Publications' }).getAttribute('href')).toBe('/fr/publications')

    expect(screen.getByText('Rapport Artibonite : résumé')).toBeTruthy()
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('a[href^="javascript"]')).toBeNull()
    expect(screen.getByRole('img', { name: 'Carte du département' })).toBeTruthy()
    expect(screen.getByText('choléra')).toBeTruthy()

    const download = screen.getByRole('link', { name: /Télécharger le PDF.*Rapport Artibonite.*239 Ko/ })
    expect(download.getAttribute('href')).toBe(PDF_URL)
    expect(screen.getByText('Document PDF, 239 Ko')).toBeTruthy()
    const doi = screen.getByRole('link', { name: /10\.1234\/piwet\.2025/ })
    expect(doi.getAttribute('href')).toBe('https://doi.org/10.1234/piwet.2025')
    expect(doi.getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByText('CC BY 4.0')).toBeTruthy()
    await waitFor(() => expect(document.title).toBe('Rapport Artibonite — PIWÈT | PIWÈT SANTE AYITI'))
  })

  it('publication absente ou non publiée (404) : message et retour au catalogue', async () => {
    fetchPublication.mockRejectedValue(new ContentNotFoundError('/publications/x'))
    renderDetail('/fr/publications/inconnue')
    expect(await screen.findByText("Cette publication n'existe pas ou n'est pas encore publiée.")).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Publication' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Voir toutes les publications' }).getAttribute('href')).toBe('/fr/publications')
    expect(screen.queryByRole('link', { name: /Télécharger/ })).toBeNull()
  })
})

describe('ResearchPage', () => {
  it('présentation, publications récentes et accès au catalogue', async () => {
    fetchPublications.mockResolvedValue(page(ITEMS))
    renderAt('/fr/recherche', <ResearchPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Recherche et publications' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Consulter toutes les publications' }).getAttribute('href')).toBe('/fr/publications')
    const recent = screen.getByRole('region', { name: 'Publications récentes' })
    expect(await within(recent).findByRole('link', { name: 'Rapport Artibonite' })).toBeTruthy()
    expect(within(recent).getByRole('link', { name: 'Rapport Artibonite' }).closest('h3')).toBeTruthy()
    expect(fetchPublications).toHaveBeenCalledWith({ locale: 'fr', limit: 3 }, expect.anything())
  })
})

describe('Publications en HT, ES et EN (sous-étape 4)', () => {
  it('créole : libellés traduits, sans repli sur le français', async () => {
    fetchPublications.mockResolvedValue(page(ITEMS))
    const { container } = renderCatalog('/ht/publications')
    await screen.findByRole('link', { name: 'Rapport Artibonite' })

    expect(screen.getByRole('heading', { level: 1, name: 'Piblikasyon' })).toBeTruthy()
    expect(screen.getByRole('complementary', { name: 'Filtre piblikasyon yo' })).toBeTruthy()
    expect(screen.getByRole('searchbox', { name: 'Chèche yon piblikasyon' })).toBeTruthy()
    expect(screen.getByText('2 piblikasyon afiche sou 2')).toBeTruthy()
    expect(screen.getByText('Rapò teknik', { selector: '.publication-badge span, .publication-badge' })).toBeTruthy()
    expect(container.textContent).toContain('Mas 2025')
    // Aucun texte d'interface servi en français (repli marqué lang="fr").
    const interfaceFallback = [...container.querySelectorAll('[lang="fr"]')].filter((el) => !el.closest('h2, .publication-meta'))
    expect(interfaceFallback).toHaveLength(0)
  })

  it.each([
    ['ht', 'Li', 'Li : Rapport Artibonite', 'Telechaje PDF « Rapport Artibonite » (239 Ko) (nouvo onglè)'],
    ['es', 'Leer', 'Leer: Rapport Artibonite', 'Descargar el PDF de «Rapport Artibonite» (239 KB) (nueva pestaña)'],
    ['en', 'Read', 'Read: Rapport Artibonite', 'Download PDF: Rapport Artibonite (239 KB) (opens in a new tab)'],
  ])('%s : le nom accessible des boutons contient leur libellé visible', async (lng, read, readName, pdfName) => {
    fetchPublications.mockResolvedValue(page(ITEMS))
    renderCatalog(`/${lng}/publications`)
    const readLink = await screen.findByRole('link', { name: readName })
    expect(readLink.textContent).toBe(read)
    const pdf = screen.getByRole('link', { name: pdfName })
    expect(pdfName).toContain(pdf.textContent.replace('↓', '').trim())
  })

  it.each([
    ['ht', 'Telechaje PDF'],
    ['es', 'Descargar el PDF'],
    ['en', 'Download PDF'],
  ])('%s : bouton de téléchargement de la fiche, libellé visible inclus dans son nom', async (lng, visible) => {
    fetchPublication.mockResolvedValue({ ...ITEMS[0], description: null, keywords: [], doi: null, license: null, seoTitle: null, seoDescription: null })
    renderDetail(`/${lng}/publications/rapport-artibonite`)
    const link = await screen.findByRole('link', { name: new RegExp(`^${visible}`) })
    expect(link.textContent.replace('↓', '').trim()).toBe(visible)
  })
})
