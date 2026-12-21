import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  ContentNotFoundError,
  fetchExpertise,
  fetchExpertiseList,
  fetchFounder,
  fetchPage,
  fetchService,
  fetchServiceList,
} from '../services/api/content.js'
import { renderAt } from '../test/render.jsx'
import ExpertiseDetailPage from './ExpertiseDetailPage.jsx'
import ExpertisePage from './ExpertisePage.jsx'
import HomePage from './HomePage.jsx'
import ServiceDetailPage from './ServiceDetailPage.jsx'
import ServicesPage from './ServicesPage.jsx'

vi.mock('../services/api/content.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchExpertiseList: vi.fn(),
  fetchExpertise: vi.fn(),
  fetchServiceList: vi.fn(),
  fetchService: vi.fn(),
  fetchPage: vi.fn(),
  fetchFounder: vi.fn(),
}))

const entry = (slug, label, extra = {}) => ({
  slug,
  icon: 'public-health',
  label,
  shortDescription: `${label} : description courte`,
  locale: 'fr',
  fallback: false,
  ...extra,
})

const DOMAINS = [
  entry('sante-publique', 'Santé publique'),
  entry('politique-sanitaire', 'Politique sanitaire', { icon: 'health-policy' }),
  entry('economie-de-la-sante', 'Économie de la santé', { icon: 'health-economics' }),
]

const SERVICES = [
  entry('conseil-et-consultation-technique', 'Conseil et consultation technique', { icon: 'consulting' }),
  entry('formation-et-renforcement-des-capacites', 'Formation et renforcement des capacités', { icon: 'training' }),
]

const detail = (slug, label, extra = {}) => ({
  ...entry(slug, label),
  description: null,
  seoTitle: null,
  seoDescription: null,
  ...extra,
})

const renderDetail = (url, Page, segment) =>
  renderAt(url, <Page />, { routes: [{ path: `/:lang/${segment}/:slug`, element: <Page /> }] })

beforeEach(() => {
  vi.resetAllMocks()
})

describe('ExpertisePage (§ 7.1, § 7.3)', () => {
  it('chargement, puis cartes numérotées dans l’ordre de l’API, une carte = un lien', async () => {
    fetchExpertiseList.mockResolvedValue(DOMAINS)
    renderAt('/fr/expertise', <ExpertisePage />)

    expect(screen.getByRole('status').textContent).toContain('Chargement du contenu…')
    expect(screen.getByRole('heading', { level: 1, name: "Domaines d'expertise" })).toBeTruthy()
    expect(
      screen.getByText('Une expertise multidisciplinaire au service du renforcement du système de santé haïtien.'),
    ).toBeTruthy()

    await screen.findByRole('link', { name: 'Santé publique' })
    const cards = screen.getAllByRole('listitem').filter((li) => li.classList.contains('catalog-card'))
    expect(cards).toHaveLength(3)
    cards.forEach((card, index) => {
      const links = within(card).getAllByRole('link')
      expect(links).toHaveLength(1)
      expect(links[0].getAttribute('href')).toBe(`/fr/expertise/${DOMAINS[index].slug}`)
      expect(links[0].textContent).toBe(DOMAINS[index].label)
      expect(card.textContent).toContain(`0${index + 1}`)
      expect(card.textContent).toContain(DOMAINS[index].shortDescription)
      // « En savoir plus » : repère visuel, pas un second lien annoncé.
      expect(within(card).getByText('En savoir plus').getAttribute('aria-hidden')).toBe('true')
      expect(card.querySelector('svg').getAttribute('aria-hidden')).toBe('true')
    })
    expect(fetchExpertiseList).toHaveBeenCalledWith('fr', expect.anything())
  })

  it('navigation clavier : un arrêt de tabulation par carte, dans l’ordre', async () => {
    fetchExpertiseList.mockResolvedValue(DOMAINS)
    renderAt('/fr/expertise', <ExpertisePage />)
    await screen.findByRole('link', { name: 'Santé publique' })

    const user = userEvent.setup()
    const cardStops = []
    for (let i = 0; i < 4; i++) {
      await user.tab()
      const card = document.activeElement.closest('.card--link')
      // Le focus est porté par le lien du titre (contour reporté sur la carte en CSS).
      if (card) cardStops.push([document.activeElement.getAttribute('href'), card.textContent.includes('En savoir plus')])
    }
    // Fil d'Ariane (Accueil), puis une seule étape par carte, dans l'ordre éditorial.
    expect(cardStops).toEqual(DOMAINS.map((d) => [`/fr/expertise/${d.slug}`, true]))
  })

  it('texte en repli marqué lang="fr" sur une page créole', async () => {
    fetchExpertiseList.mockResolvedValue([entry('sante-publique', 'Santé publique', { fallback: true })])
    renderAt('/ht/expertise', <ExpertisePage />)
    const link = await screen.findByRole('link', { name: 'Santé publique' })
    expect(link.closest('h2').getAttribute('lang')).toBe('fr')
    expect(link.getAttribute('href')).toBe('/ht/expertise/sante-publique')
  })

  it('vide : message explicite ; erreur : message et relance', async () => {
    fetchExpertiseList.mockResolvedValueOnce([])
    const { unmount } = renderAt('/fr/expertise', <ExpertisePage />)
    expect(await screen.findByText("Les domaines d'expertise seront publiés prochainement.")).toBeTruthy()
    unmount()

    fetchExpertiseList.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce(DOMAINS)
    renderAt('/fr/expertise', <ExpertisePage />)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('link', { name: 'Santé publique' })).toBeTruthy()
  })
})

describe('ServicesPage (§ 7.2, § 7.3)', () => {
  it('cartes sans numéro ni sous-titre, liens vers les fiches', async () => {
    fetchServiceList.mockResolvedValue(SERVICES)
    renderAt('/fr/services', <ServicesPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Nos services' })).toBeTruthy()
    const link = await screen.findByRole('link', { name: 'Conseil et consultation technique' })
    expect(link.getAttribute('href')).toBe('/fr/services/conseil-et-consultation-technique')
    expect(link.closest('li').querySelector('.catalog-card__number')).toBeNull()
    expect(screen.queryByText(/expertise multidisciplinaire/)).toBeNull()
  })
})

describe('ExpertiseDetailPage / ServiceDetailPage', () => {
  it('fiche : fil d’Ariane, titre, description assainie et appel à l’action vers le contact', async () => {
    fetchExpertise.mockResolvedValue(
      detail('sante-publique', 'Santé publique', {
        description: '<p>Détail<script>alert(1)</script><a href="javascript:x()">lien</a></p>',
        seoTitle: 'Santé publique — expertise',
      }),
    )
    const { container } = renderDetail('/fr/expertise/sante-publique', ExpertiseDetailPage, 'expertise')

    expect(await screen.findByRole('heading', { level: 1, name: 'Santé publique' })).toBeTruthy()
    expect(fetchExpertise).toHaveBeenCalledWith('sante-publique', 'fr', expect.anything())

    const crumbs = within(screen.getByRole('navigation', { name: "Fil d'Ariane" }))
    expect(crumbs.getByRole('link', { name: 'Accueil' }).getAttribute('href')).toBe('/fr')
    expect(crumbs.getByRole('link', { name: "Domaines d'expertise" }).getAttribute('href')).toBe('/fr/expertise')
    expect(crumbs.getByText('Santé publique').closest('[aria-current]').getAttribute('aria-current')).toBe('page')

    expect(screen.getByText('Santé publique : description courte')).toBeTruthy()
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('a[href^="javascript"]')).toBeNull()
    expect(screen.getByText('Détail', { exact: false })).toBeTruthy()

    const cta = screen.getByRole('region', { name: 'Un besoin dans ce domaine ?' })
    expect(within(cta).getByRole('link', { name: 'Nous contacter' }).getAttribute('href')).toBe('/fr/contact')
    expect(screen.getByRole('link', { name: 'Voir tous les domaines' }).getAttribute('href')).toBe('/fr/expertise')
    await waitFor(() => expect(document.title).toBe('Santé publique — expertise | PIWÈT SANTE AYITI'))
  })

  it('fiche absente ou non publiée (404) : message et retour à la liste, sans contenu', async () => {
    fetchService.mockRejectedValue(new ContentNotFoundError('/services/x'))
    renderDetail('/fr/services/inconnu', ServiceDetailPage, 'services')

    expect(await screen.findByText("Ce service n'existe pas ou n'est pas encore publié.")).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Service' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Voir tous les services' }).getAttribute('href')).toBe('/fr/services')
    expect(screen.queryByRole('link', { name: 'Nous contacter' })).toBeNull()
  })

  it('erreur réseau : message et relance', async () => {
    fetchService.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce(detail('conseil', 'Conseil'))
    renderDetail('/fr/services/conseil', ServiceDetailPage, 'services')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Conseil' })).toBeTruthy()
  })
})

describe('HomePage : aperçu des domaines (M2)', () => {
  it('affiche les domaines publiés en cartes compactes vers leurs fiches', async () => {
    fetchPage.mockRejectedValue(new Error('réseau'))
    fetchFounder.mockRejectedValue(new ContentNotFoundError('/founder'))
    fetchExpertiseList.mockResolvedValue(DOMAINS)
    renderAt('/fr', <HomePage />)

    const section = screen.getByRole('region', { name: "Nos domaines d'expertise" })
    const link = await within(section).findByRole('link', { name: 'Économie de la santé' })
    expect(link.getAttribute('href')).toBe('/fr/expertise/economie-de-la-sante')
    expect(link.closest('h3')).not.toBeNull()
    expect(within(section).getAllByRole('listitem')).toHaveLength(3)
    expect(within(section).queryByText('En savoir plus')).toBeNull()
    expect(within(section).getByRole('link', { name: 'Voir tous les domaines' }).getAttribute('href')).toBe('/fr/expertise')
  })
})
