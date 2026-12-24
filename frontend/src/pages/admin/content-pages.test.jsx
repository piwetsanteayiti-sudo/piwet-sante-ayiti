import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { createAdminI18n } from '../../features/admin/i18n/admin-i18n.js'
import { AdminSessionContext } from '../../features/admin/useAdminSession.js'
import { adminClient } from '../../services/api/admin.js'
import ContentEditPage from './ContentEditPage.jsx'
import ContentListPage from './ContentListPage.jsx'

const ID = '11111111-1111-4111-8111-111111111111'

function page(overrides = {}) {
  return {
    id: ID,
    slug: 'a-propos',
    pageType: 'about',
    sortOrder: 1,
    status: 'draft',
    publishedAt: null,
    updatedAt: '2026-12-20T15:00:00Z',
    translations: [
      { locale: 'fr', title: 'À propos', summary: 'Résumé', body: '<p>Corps <script>alert(1)</script></p>', seoTitle: null, seoDescription: null, updatedAt: '2026-12-20T15:00:00Z' },
    ],
    ...overrides,
  }
}

/** API simulée : routes → réponses ; chaque appel est enregistré. */
function mockApi(handlers) {
  const calls = []
  adminClient.defaults.adapter = async (config) => {
    const call = {
      method: config.method,
      url: config.url,
      params: config.params,
      body: config.data ? JSON.parse(config.data) : undefined,
    }
    calls.push(call)
    const handler = handlers[`${config.method.toUpperCase()} ${config.url}`]
    const [status, data] = handler ? handler(call) : [404, { message: 'Ressource introuvable' }]
    if (status >= 400) {
      const error = new Error(`HTTP ${status}`)
      error.response = { status, data, headers: {}, config }
      throw error
    }
    return { status, data, headers: {}, config }
  }
  return calls
}

const ROUTES = [
  { path: '/admin/pages', id: 'admin-list-pages', Component: ContentListPage },
  { path: '/admin/pages/:id', id: 'admin-edit-pages', Component: ContentEditPage },
  { path: '/admin/actualites/:id', id: 'admin-edit-news', Component: ContentEditPage },
  { path: '/admin/a-propos/valeurs', id: 'admin-list-values', Component: ContentListPage },
  { path: '/admin/a-propos/fondateur', id: 'admin-edit-founder', Component: ContentEditPage },
]

function renderAdmin(url, role = 'editor') {
  const i18n = createAdminI18n('fr')
  const router = createMemoryRouter(ROUTES, { initialEntries: [url] })
  render(
    <I18nextProvider i18n={i18n}>
      <AdminSessionContext.Provider value={{ status: 'authenticated', profile: { id: 'p', role, aal: 'aal2' } }}>
        <RouterProvider router={router} />
      </AdminSessionContext.Provider>
    </I18nextProvider>,
  )
  return router
}

afterEach(() => {
  delete adminClient.defaults.adapter
})

describe('Liste des contenus', () => {
  it('affiche les lignes, les langues traduites et le lien vers l’éditeur', async () => {
    mockApi({ 'GET /admin/pages': () => [200, { data: [page()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }] })
    renderAdmin('/admin/pages')
    const row = (await screen.findByRole('link', { name: 'a-propos' })).closest('tr')
    expect(row.getAttribute('class')).toBeNull()
    expect(within(row).getByText('À propos')).toBeTruthy()
    expect(within(row).getByText('Brouillon')).toBeTruthy()
    const locales = within(row).getByRole('list', { name: 'Langues' })
    expect(locales.querySelector('.is-complete').textContent).toContain('FR')
    expect(locales.querySelectorAll('.is-missing')).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'a-propos' }).getAttribute('href')).toBe(`/admin/pages/${ID}`)
  })

  it('recherche, filtre et tri passent à l’API, dans l’URL', async () => {
    const calls = mockApi({ 'GET /admin/pages': () => [200, { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } }] })
    const user = userEvent.setup()
    const router = renderAdmin('/admin/pages')
    await screen.findByText('Aucun contenu ne correspond.')
    await user.type(screen.getByLabelText('Rechercher par Identifiant d’URL (slug)'), 'propos')
    await user.click(screen.getByRole('button', { name: 'Appliquer' }))
    await user.selectOptions(screen.getByLabelText('Statut'), 'review')
    await user.selectOptions(screen.getByLabelText('Trier par'), 'slug:desc')
    await screen.findByText('Aucun contenu ne correspond.')
    expect(calls.at(-1).params).toEqual({ page: 1, limit: 20, q: 'propos', status: 'review', sort: 'slug', order: 'desc' })
    expect(router.state.location.search).toBe('?q=propos&status=review&sort=slug&order=desc')
  })

  it('pagination', async () => {
    const calls = mockApi({
      'GET /admin/pages': ({ params }) => [200, { data: [page({ slug: `page-${params.page}` })], meta: { page: params.page, limit: 20, total: 45, totalPages: 3 } }],
    })
    const user = userEvent.setup()
    renderAdmin('/admin/pages')
    await screen.findByText('Page 1 sur 3')
    expect(screen.getByRole('button', { name: 'Précédent' }).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Suivant' }))
    expect(await screen.findByRole('link', { name: 'page-2' })).toBeTruthy()
    expect(calls.at(-1).params.page).toBe(2)
  })

  it('bouton « Nouveau » selon le rôle (confort : l’API décide)', async () => {
    mockApi({ 'GET /admin/pages': () => [200, { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } }] })
    renderAdmin('/admin/pages', 'translator')
    await screen.findByText('Aucun contenu ne correspond.')
    expect(screen.queryByRole('link', { name: 'Nouveau' })).toBeNull()
  })

  it('valeurs (vue À propos non paginée) : filtrées dans le navigateur, onglets du groupe', async () => {
    mockApi({
      'GET /admin/about': () => [
        200,
        {
          values: [
            { id: 'v1', code: 'equite', status: 'published', sortOrder: 2, translations: [{ locale: 'fr', label: 'Équité' }] },
            { id: 'v2', code: 'ethique', status: 'draft', sortOrder: 1, translations: [] },
          ],
          governance: [],
        },
      ],
    })
    const user = userEvent.setup()
    renderAdmin('/admin/a-propos/valeurs', 'admin')
    expect(await screen.findByRole('link', { name: 'ethique' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'À propos et fondateur' }).textContent).toContain('Gouvernance')
    await user.selectOptions(screen.getByLabelText('Statut'), 'published')
    expect(await screen.findByRole('link', { name: 'equite' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'ethique' })).toBeNull()
  })

  it('erreur de l’API : message et relance', async () => {
    let fail = true
    mockApi({
      'GET /admin/pages': () => (fail ? ((fail = false), [500, {}]) : [200, { data: [page()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }]),
    })
    const user = userEvent.setup()
    renderAdmin('/admin/pages')
    await user.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('link', { name: 'a-propos' })).toBeTruthy()
  })
})

describe('Éditeur de contenu', () => {
  it('enregistre seulement les champs modifiés', async () => {
    const calls = mockApi({
      [`GET /admin/pages/${ID}`]: () => [200, page()],
      [`PATCH /admin/pages/${ID}`]: ({ body }) => [200, page({ ...body })],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/pages/${ID}`)
    const order = await screen.findByLabelText('Ordre d’affichage')
    await user.clear(order)
    await user.type(order, '5')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Modifications enregistrées.')).toBeTruthy()
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ sortOrder: 5 })
  })

  it('contrôle les champs avant l’envoi', async () => {
    const calls = mockApi({ [`GET /admin/pages/${ID}`]: () => [200, page()] })
    const user = userEvent.setup()
    renderAdmin(`/admin/pages/${ID}`)
    const slug = await screen.findByLabelText(/Identifiant d’URL/)
    await user.clear(slug)
    await user.type(slug, 'A Propos')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Lettres minuscules, chiffres et tirets seulement (ex. sante-publique).')).toBeTruthy()
    expect(calls.filter((c) => c.method === 'patch')).toHaveLength(0)
  })

  it('traduction : onglet par langue, aperçu assaini, enregistrement', async () => {
    const calls = mockApi({
      [`GET /admin/pages/${ID}`]: () => [200, page()],
      [`PUT /admin/pages/${ID}/translations/ht`]: ({ body }) => [200, page({ translations: [...page().translations, { locale: 'ht', ...body, updatedAt: 'x' }] })],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/pages/${ID}`)
    // Premier onglet ouvert : première langue manquante (créole).
    const tab = await screen.findByRole('tab', { name: /Kreyòl/ })
    expect(tab.getAttribute('aria-selected')).toBe('true')
    const panel = screen.getByRole('tabpanel')
    await user.type(within(panel).getByLabelText('Titre *'), 'Apwopo')
    await user.click(within(panel).getByRole('button', { name: 'Gras' }))
    expect(within(panel).getByRole('complementary', { name: 'Aperçu' }).textContent).toContain('Apwopo')
    await user.click(within(panel).getByRole('button', { name: 'Enregistrer (Kreyòl)' }))
    expect(await screen.findByText('Modifications enregistrées.')).toBeTruthy()
    const put = calls.find((c) => c.method === 'put')
    expect(put.url).toBe(`/admin/pages/${ID}/translations/ht`)
    expect(put.body).toEqual({ title: 'Apwopo', summary: null, body: '<strong></strong>', seoTitle: null, seoDescription: null })
  })

  it('aperçu : le script du texte riche n’est jamais exécuté ni rendu', async () => {
    mockApi({ [`GET /admin/pages/${ID}`]: () => [200, page()] })
    const user = userEvent.setup()
    renderAdmin(`/admin/pages/${ID}`)
    await user.click(await screen.findByRole('tab', { name: /Français/ }))
    const preview = screen.getByRole('complementary', { name: 'Aperçu' })
    expect(preview.textContent).toContain('Corps')
    expect(preview.querySelector('script')).toBeNull()
  })

  it('Traducteur : champs généraux et français en lecture seule, statut non modifiable', async () => {
    mockApi({ [`GET /admin/pages/${ID}`]: () => [200, page()] })
    const user = userEvent.setup()
    renderAdmin(`/admin/pages/${ID}`, 'translator')
    expect((await screen.findByLabelText('Ordre d’affichage')).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    expect(screen.getByText('Votre rôle ne permet pas de changer le statut de ce contenu.')).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: /Français/ }))
    expect(screen.getByText(/seuls l’Éditeur et l’Administrateur le modifient/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Enregistrer (Français)' })).toBeNull()
  })

  it('actualité publiée : l’Éditeur peut seulement archiver', async () => {
    mockApi({
      [`GET /admin/actualites/${ID}`]: () => [404, {}],
      [`GET /admin/news/${ID}`]: () => [200, { ...page({ status: 'published', publishedAt: '2026-12-01T12:00:00Z' }), slug: 'nouvelle' }],
    })
    renderAdmin(`/admin/actualites/${ID}`, 'editor')
    await screen.findByRole('heading', { name: 'Statut et publication' })
    const section = screen.getByRole('heading', { name: 'Statut et publication' }).closest('section')
    expect(within(section).getAllByRole('button').map((b) => b.textContent)).toEqual(['Archiver'])
  })

  it('Administrateur : publication programmée d’une actualité', async () => {
    const calls = mockApi({
      [`GET /admin/news/${ID}`]: () => [200, { ...page(), slug: 'nouvelle' }],
      [`PATCH /admin/news/${ID}/status`]: ({ body }) => [200, { ...page({ status: body.status, publishedAt: body.publishedAt }), slug: 'nouvelle', scheduled: true }],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/actualites/${ID}`, 'admin')
    await user.type(await screen.findByLabelText('Date et heure de publication (facultatif)'), '2027-01-15T09:30')
    await user.click(screen.getByRole('button', { name: 'Publier' }))
    expect(await screen.findByText(/\(programmé\)/)).toBeTruthy()
    const body = calls.find((c) => c.method === 'patch').body
    expect(body.status).toBe('published')
    expect(body.publishedAt).toBe(new Date('2027-01-15T09:30').toISOString())
  })

  it('Administrateur : actualité programmée, nouvelle date ou publication immédiate (ANO-05)', async () => {
    const FUTURE = '2027-01-23T07:30:00.000Z'
    const calls = mockApi({
      [`GET /admin/news/${ID}`]: () => [200, { ...page({ status: 'published', publishedAt: FUTURE }), slug: 'nouvelle', scheduled: true }],
      [`PATCH /admin/news/${ID}/status`]: ({ body }) => [200, { ...page({ status: 'published', publishedAt: body.publishedAt }), slug: 'nouvelle', scheduled: Date.parse(body.publishedAt) > Date.now() }],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/actualites/${ID}`, 'admin')
    const section = (await screen.findByRole('heading', { name: 'Statut et publication' })).closest('section')
    const reschedule = within(section).getByRole('button', { name: 'Modifier la date' })
    expect(reschedule.disabled).toBe(true)
    await user.type(within(section).getByLabelText('Nouvelle date et heure de publication'), '2027-02-01T10:00')
    await user.click(reschedule)
    let body = calls.filter((c) => c.method === 'patch').at(-1).body
    expect(body).toEqual({ status: 'published', publishedAt: new Date('2027-02-01T10:00').toISOString() })

    const before = Date.now()
    await user.click(await within(section).findByRole('button', { name: 'Publier maintenant' }))
    body = calls.filter((c) => c.method === 'patch').at(-1).body
    expect(body.status).toBe('published')
    expect(Date.parse(body.publishedAt)).toBeGreaterThanOrEqual(before - 1000)
    expect(Date.parse(body.publishedAt)).toBeLessThanOrEqual(Date.now())
    // Publiée : plus de contrôle de programmation.
    await screen.findByText(/Statut actuel/)
    expect(within(section).queryByRole('button', { name: 'Publier maintenant' })).toBeNull()
  })

  it('Éditeur : aucune modification de la date d’une actualité programmée (note 4)', async () => {
    mockApi({
      [`GET /admin/news/${ID}`]: () => [200, { ...page({ status: 'published', publishedAt: '2027-01-23T07:30:00.000Z' }), slug: 'nouvelle', scheduled: true }],
    })
    renderAdmin(`/admin/actualites/${ID}`, 'editor')
    const section = (await screen.findByRole('heading', { name: 'Statut et publication' })).closest('section')
    expect(within(section).queryByRole('button', { name: 'Publier maintenant' })).toBeNull()
    expect(within(section).queryByRole('button', { name: 'Modifier la date' })).toBeNull()
    expect(within(section).queryByLabelText('Nouvelle date et heure de publication')).toBeNull()
  })

  it('conflit (409) : message de l’API affiché', async () => {
    mockApi({
      [`GET /admin/pages/${ID}`]: () => [200, page({ translations: [] })],
      [`PATCH /admin/pages/${ID}/status`]: () => [409, { message: 'La traduction française est requise avant publication' }],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/pages/${ID}`, 'editor')
    await user.click(await screen.findByRole('button', { name: 'Publier' }))
    expect(await screen.findByText(/La traduction française est requise avant publication/)).toBeTruthy()
  })

  it('refus du rôle (403) : message générique', async () => {
    mockApi({
      [`GET /admin/pages/${ID}`]: () => [200, page()],
      [`PATCH /admin/pages/${ID}`]: () => [403, { message: 'Accès refusé' }],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/pages/${ID}`, 'editor')
    const order = await screen.findByLabelText('Ordre d’affichage')
    await user.type(order, '0')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Action non autorisée pour votre rôle.')).toBeTruthy()
  })

  it('création : POST puis ouverture de l’éditeur du nouveau contenu', async () => {
    const calls = mockApi({
      'POST /admin/pages': ({ body }) => [201, page({ ...body, translations: [] })],
      [`GET /admin/pages/${ID}`]: () => [200, page({ slug: 'nouvelle-page', translations: [] })],
    })
    const user = userEvent.setup()
    const router = renderAdmin('/admin/pages/nouveau', 'editor')
    await user.type(await screen.findByLabelText(/Identifiant d’URL/), 'nouvelle-page')
    await user.selectOptions(screen.getByLabelText(/Type de page/), 'standard')
    await user.click(screen.getByRole('button', { name: 'Créer' }))
    expect(await screen.findByRole('heading', { name: 'Traductions' })).toBeTruthy()
    expect(calls.find((c) => c.method === 'post').body).toEqual({ slug: 'nouvelle-page', pageType: 'standard' })
    expect(router.state.location.pathname).toBe(`/admin/pages/${ID}`)
  })

  it('création refusée au Traducteur ; identifiant invalide → introuvable, sans appel', async () => {
    const calls = mockApi({})
    renderAdmin('/admin/pages/nouveau', 'translator')
    expect(await screen.findByRole('heading', { name: 'Action non autorisée pour votre rôle.' })).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('identifiant non UUID : page introuvable, sans appel à l’API', async () => {
    const calls = mockApi({})
    renderAdmin('/admin/pages/..%2Fusers', 'admin')
    expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('fondateur : contenu unique, sans création', async () => {
    const calls = mockApi({
      'GET /admin/founder': () => [
        200,
        { id: ID, fullName: 'Prénom Nom', profileUrl: null, status: 'published', publishedAt: null, updatedAt: '2026-12-01T00:00:00Z', translations: [] },
      ],
      'PUT /admin/founder/translations/ht': ({ body }) => [200, { id: ID, fullName: 'Prénom Nom', status: 'published', translations: [{ locale: 'ht', ...body }] }],
    })
    const user = userEvent.setup()
    renderAdmin('/admin/a-propos/fondateur', 'editor')
    const panel = await screen.findByRole('tabpanel')
    await user.type(within(panel).getByLabelText(/Fonction/), 'Fondatè')
    await user.type(within(panel).getByLabelText(/Formation/), 'MPH{Enter}PhD')
    await user.click(within(panel).getByRole('button', { name: 'Enregistrer (Kreyòl)' }))
    await screen.findByText('Modifications enregistrées.')
    expect(calls.find((c) => c.method === 'put').body).toMatchObject({ role: 'Fondatè', education: ['MPH', 'PhD'] })
  })
})
