import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  ContentNotFoundError,
  fetchAbout,
  fetchExpertiseList,
  fetchFounder,
  fetchPage,
  fetchPublications,
} from '../services/api/content.js'
import { renderAt } from '../test/render.jsx'
import AboutPage from './AboutPage.jsx'
import FounderPage from './FounderPage.jsx'
import HomePage from './HomePage.jsx'

vi.mock('../services/api/content.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchPage: vi.fn(),
  fetchAbout: vi.fn(),
  fetchFounder: vi.fn(),
  fetchExpertiseList: vi.fn(),
  fetchPublications: vi.fn(),
}))

const notFound = () => Promise.reject(new ContentNotFoundError('/founder'))

const FOUNDER = {
  fullName: 'Guivemy-Fédelson SIJUSTE',
  role: 'Fondateur – Président-Directeur Général',
  education: ['Licence en Gestion des Services de Santé', 'Master en Santé publique (en cours)'],
  shortBio: 'Spécialiste en gestion des services de santé.',
  biography:
    '<p>Parcours <script>alert(1)</script><a href="javascript:alert(1)">lien</a></p><ul><li><strong>Clinique et innovation</strong> : cardiologie</li></ul>',
  profileUrl: null,
  locale: 'fr',
  fallback: false,
}

const page = (slug, title, extra = {}) => ({
  slug,
  type: 'about_section',
  title,
  summary: null,
  body: null,
  seoTitle: null,
  seoDescription: null,
  locale: 'fr',
  fallback: false,
  ...extra,
})

const ABOUT = {
  intro: page('a-propos', 'À propos de nous', { type: 'about', summary: 'Découvrez Piwèt Sante Ayiti.' }),
  sections: [
    page('histoire', 'Notre histoire', { body: 'Piwèt Sante Ayiti est née…' }),
    page('mission', 'Notre mission', { body: 'Contribuer au renforcement…' }),
    page('vision', 'Notre vision', { body: 'Devenir une organisation de référence…' }),
  ],
  values: [
    { code: 'equite-en-sante', icon: 'equity', label: 'Équité en santé', description: null, locale: 'fr', fallback: false },
    { code: 'droits-humains', icon: 'rights', label: 'Respect des droits humains', description: null, locale: 'fr', fallback: false },
  ],
  governance: [],
}

beforeEach(() => {
  vi.resetAllMocks()
  // Aperçu des domaines (M2) : aucun domaine publié par défaut.
  fetchExpertiseList.mockResolvedValue([])
  // Publications récentes (M3) : aucune publication par défaut.
  fetchPublications.mockResolvedValue({ items: [], meta: { page: 1, limit: 3, total: 0, totalPages: 0 }, facets: { categories: [], years: [], total: 0 } })
})

describe('HomePage (§ 5)', () => {
  it('affiche le hero de référence et ses deux CTA, même sans API', async () => {
    fetchPage.mockRejectedValue(new Error('réseau'))
    fetchFounder.mockImplementation(notFound)
    renderAt('/fr', <HomePage />)

    expect(screen.getByRole('heading', { level: 1, name: 'La connaissance pour transformer la santé.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Découvrir nos services' }).getAttribute('href')).toBe('/fr/services')
    expect(screen.getByRole('link', { name: 'Consulter nos publications' }).getAttribute('href')).toBe('/fr/publications')
    await waitFor(() => expect(fetchPage).toHaveBeenCalledWith('accueil', 'fr', expect.anything()))
  })

  it('remplace le hero par la page « accueil » de l’API, avec lang si repli', async () => {
    fetchPage.mockResolvedValue(page('accueil', 'Titre édité', { type: 'home', summary: 'Texte édité', locale: 'fr', fallback: true }))
    fetchFounder.mockImplementation(notFound)
    renderAt('/ht', <HomePage />)

    const h1 = await screen.findByRole('heading', { level: 1, name: 'Titre édité' })
    expect(h1.getAttribute('lang')).toBe('fr')
  })

  it('présente les 4 accès rapides et des états vides sans données fictives ; l’infolettre est dans le pied de page (aucun domaine publié)', async () => {
    fetchPage.mockRejectedValue(new Error('réseau'))
    fetchFounder.mockImplementation(notFound)
    renderAt('/fr', <HomePage />)

    // Titre visible « Nos services » (maquette PDF, refonte UX/UI étape 5)
    const quick = screen.getByRole('region', { name: 'Nos services' })
    expect(within(quick).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/fr/services/conseil-et-consultation-technique',
      '/fr/services/recherche-et-etudes-scientifiques',
      '/fr/services/formation-et-renforcement-des-capacites',
      '/fr/partenariats',
    ])
    expect(await screen.findByText("Les domaines d'expertise seront présentés ici prochainement.")).toBeTruthy()
    expect(await screen.findByText("Aucune publication n'est disponible pour le moment.")).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Devenez notre partenaire' }).getAttribute('href')).toBe('/fr/partenariats')
    // Décision du 22/12/2026 (refonte UX/UI, étape 3) : bloc du pied de page, plus de section sur l’accueil.
    expect(screen.queryByRole('region', { name: 'Restez informé(e)' })).toBeNull()
  })

  it('n’affiche pas le profil du fondateur : il n’est présenté que sur sa page dédiée', async () => {
    fetchPage.mockRejectedValue(new Error('réseau'))
    fetchFounder.mockResolvedValue(FOUNDER)
    renderAt('/fr', <HomePage />)
    await waitFor(() => expect(fetchPage).toHaveBeenCalled())
    expect(fetchFounder).not.toHaveBeenCalled()
    expect(screen.queryByText(FOUNDER.fullName)).toBeNull()
    expect(screen.queryByRole('link', { name: 'Voir son profil complet' })).toBeNull()
  })
})

describe('AboutPage (§ 6.1)', () => {
  it('affiche un état de chargement accessible, puis le contenu publié', async () => {
    fetchAbout.mockResolvedValue(ABOUT)
    fetchFounder.mockImplementation(notFound)
    renderAt('/fr/a-propos', <AboutPage />)

    expect(screen.getByRole('status').textContent).toContain('Chargement du contenu…')
    expect(await screen.findByRole('heading', { level: 1, name: 'À propos de nous' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Notre histoire',
      'Notre mission',
      'Notre vision',
      'Nos valeurs',
      // Appel à l'action final vers le contact (§ 10.4, ANO-02).
      'Une question, un projet ?',
    ])
    expect(within(screen.getByRole('region', { name: 'Nos valeurs' })).getAllByRole('listitem')).toHaveLength(2)
    // Gouvernance et nature non publiées : masquées ; fondateur jamais présenté ici (page dédiée).
    expect(fetchFounder).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'Notre gouvernance' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Notre fondateur' })).toBeNull()
  })

  it('affiche la gouvernance publiée en organigramme', async () => {
    fetchAbout.mockResolvedValue({
      ...ABOUT,
      governance: [
        {
          code: 'assemblee-generale',
          name: 'Assemblée générale',
          role: 'Organe suprême',
          description: null,
          locale: 'fr',
          fallback: false,
          children: [
            { code: 'conseil', name: 'Conseil d’administration', role: null, description: null, locale: 'fr', fallback: false, children: [] },
          ],
        },
      ],
    })
    fetchFounder.mockImplementation(notFound)
    renderAt('/fr/a-propos', <AboutPage />)

    const chart = await screen.findByRole('list', { name: 'Notre gouvernance' })
    expect(within(chart).getByText('Assemblée générale')).toBeTruthy()
    expect(within(chart).getByText('Conseil d’administration').closest('ul')).not.toBe(chart)
  })

  it('erreur : message et bouton de relance', async () => {
    fetchAbout.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce(ABOUT)
    fetchFounder.mockImplementation(notFound)
    renderAt('/fr/a-propos', <AboutPage />)

    expect((await screen.findByRole('alert')).textContent).toContain("Le contenu n'a pas pu être chargé.")
    await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('heading', { name: 'Notre histoire' })).toBeTruthy()
    expect(fetchAbout).toHaveBeenCalledTimes(2)
  })

  it('vide : message explicite', async () => {
    fetchAbout.mockResolvedValue({ intro: null, sections: [], values: [], governance: [] })
    fetchFounder.mockImplementation(notFound)
    renderAt('/fr/a-propos', <AboutPage />)
    expect(await screen.findByText('Les contenus de cette page seront publiés prochainement.')).toBeTruthy()
  })

  it('marque lang="fr" un texte affiché en repli sur une page créole', async () => {
    fetchAbout.mockResolvedValue({ ...ABOUT, sections: [page('histoire', 'Notre histoire', { fallback: true })] })
    fetchFounder.mockImplementation(notFound)
    renderAt('/ht/a-propos', <AboutPage />)
    const heading = await screen.findByRole('heading', { name: 'Notre histoire' })
    expect(heading.closest('[lang]').getAttribute('lang')).toBe('fr')
  })
})

describe('FounderPage (§ 6.2)', () => {
  it('profil non publié : « en cours de validation », sans données', async () => {
    fetchFounder.mockImplementation(notFound)
    renderAt('/fr/fondateur', <FounderPage />)
    expect(await screen.findByText(/en cours de validation/)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Profil du fondateur' })).toBeTruthy()
    expect(screen.queryByText(FOUNDER.fullName)).toBeNull()
  })

  it('profil publié : nom, fonction, formation et biographie assainie', async () => {
    fetchFounder.mockResolvedValue(FOUNDER)
    const { container } = renderAt('/fr/fondateur', <FounderPage />)

    expect(await screen.findByRole('heading', { level: 1, name: FOUNDER.fullName })).toBeTruthy()
    expect(screen.getByText(FOUNDER.role)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Formation académique' })).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(expect.arrayContaining(FOUNDER.education))
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('a[href^="javascript"]')).toBeNull()
    expect(screen.getByText('Parcours', { exact: false })).toBeTruthy()
    expect(container.querySelector('.rich-text ul li strong')?.textContent).toBe('Clinique et innovation')
    const portrait = screen.getByRole('img', { name: `Portrait de ${FOUNDER.fullName}` })
    expect(portrait.getAttribute('src')).toMatch(/fondateur-portrait-320.*\.webp/)
  })

  it('erreur réseau : message et relance', async () => {
    fetchFounder.mockRejectedValue(new Error('réseau'))
    renderAt('/fr/fondateur', <FounderPage />)
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })
})
