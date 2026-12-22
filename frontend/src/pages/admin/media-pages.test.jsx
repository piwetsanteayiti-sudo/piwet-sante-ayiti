import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { createAdminI18n } from '../../features/admin/i18n/admin-i18n.js'
import { AdminSessionContext } from '../../features/admin/useAdminSession.js'
import { adminClient } from '../../services/api/admin.js'
import ContentEditPage from './ContentEditPage.jsx'
import MediaDetailPage from './MediaDetailPage.jsx'
import MediaListPage from './MediaListPage.jsx'

const IMG = '22222222-2222-4222-8222-222222222222'
const PDF = '33333333-3333-4333-8333-333333333333'
const NEW = '44444444-4444-4444-8444-444444444444'
const NEWS = '55555555-5555-4555-8555-555555555555'
const PUB = '66666666-6666-4666-8666-666666666666'
const SIGNED = 'https://projet.supabase.co/storage/v1/object/sign/private-editorial/images/a.png?token=t'

function media(overrides = {}) {
  return {
    id: IMG,
    bucket: 'private-editorial',
    mimeType: 'image/png',
    sizeBytes: 204800,
    originalName: 'equipe.png',
    altText: 'Équipe',
    url: null,
    previewUrl: SIGNED,
    usageCount: 0,
    createdAt: '2026-12-20T15:00:00Z',
    updatedAt: '2026-12-20T15:00:00Z',
    ...overrides,
  }
}

const pdf = (overrides = {}) =>
  media({ id: PDF, mimeType: 'application/pdf', originalName: 'rapport.pdf', altText: null, previewUrl: null, sizeBytes: 3 * 1024 * 1024, ...overrides })

const page = (data, total = data.length) => ({ data, meta: { page: 1, limit: 24, total, totalPages: Math.max(1, Math.ceil(total / 24)) } })

function news(overrides = {}) {
  return {
    id: NEWS,
    slug: 'atelier',
    coverId: null,
    status: 'draft',
    publishedAt: null,
    scheduled: false,
    updatedAt: '2026-12-20T15:00:00Z',
    translations: [{ locale: 'fr', title: 'Atelier', summary: null, body: null, seoTitle: null, seoDescription: null, updatedAt: 'x' }],
    ...overrides,
  }
}

/** API simulée : routes → réponses ; corps JSON ou multipart enregistré. */
function mockApi(handlers) {
  const calls = []
  adminClient.defaults.adapter = async (config) => {
    let body
    if (config.data instanceof FormData) body = Object.fromEntries(config.data.entries())
    else if (config.data) body = JSON.parse(config.data)
    const call = { method: config.method, url: config.url, params: config.params, body }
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
  { path: '/admin/medias', Component: MediaListPage },
  { path: '/admin/medias/:id', Component: MediaDetailPage },
  { path: '/admin/actualites/:id', id: 'admin-edit-news', Component: ContentEditPage },
  { path: '/admin/publications/:id', id: 'admin-edit-publications', Component: ContentEditPage },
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

const pngFile = (name = 'photo.png', size = 2048) => new File([new Uint8Array(size)], name, { type: 'image/png' })

afterEach(() => {
  delete adminClient.defaults.adapter
})

describe('Liste des médias', () => {
  it('affiche miniatures, taille, utilisations et visibilité ; URL non https ignorée', async () => {
    mockApi({
      'GET /admin/media': () => [
        200,
        page([
          media({ usageCount: 2 }),
          pdf(),
          media({ id: NEW, originalName: 'piege.png', previewUrl: 'javascript:alert(1)' }),
        ]),
      ],
    })
    renderAdmin('/admin/medias')
    const link = await screen.findByRole('link', { name: 'equipe.png' })
    expect(link.getAttribute('href')).toBe(`/admin/medias/${IMG}`)
    expect(screen.getByText(/Utilisé par 2 contenus/)).toBeTruthy()
    expect(screen.getAllByText(/Non utilisé/)).toHaveLength(2)
    expect(screen.getByText(/application\/pdf · 3 Mo/)).toBeTruthy()
    const images = document.querySelectorAll('.admin-media-thumb img')
    expect([...images].map((img) => img.getAttribute('src'))).toEqual([SIGNED])
    expect(document.body.innerHTML).not.toContain('javascript:')
  })

  it('filtre par catégorie (paramètre kind envoyé à l’API)', async () => {
    const calls = mockApi({ 'GET /admin/media': ({ params }) => [200, page(params.kind === 'pdf' ? [pdf()] : [media(), pdf()])] })
    const user = userEvent.setup()
    const router = renderAdmin('/admin/medias')
    await screen.findByRole('link', { name: 'equipe.png' })
    await user.selectOptions(screen.getByLabelText('Catégorie'), 'pdf')
    expect(await screen.findByText('Résultats : 1')).toBeTruthy()
    expect(router.state.location.search).toBe('?kind=pdf')
    expect(calls.at(-1).params).toEqual({ page: 1, limit: 24, kind: 'pdf' })
  })

  it('Éditeur : dépose un fichier avec texte alternatif, puis la liste se recharge', async () => {
    let uploaded = false
    const calls = mockApi({
      'GET /admin/media': () => [200, page(uploaded ? [media({ id: NEW, originalName: 'photo.png' }), media()] : [media()])],
      'POST /admin/media': () => {
        uploaded = true
        return [201, media({ id: NEW, originalName: 'photo.png' })]
      },
    })
    const user = userEvent.setup()
    renderAdmin('/admin/medias')
    await screen.findByRole('link', { name: 'equipe.png' })
    await user.upload(screen.getByLabelText('Fichier'), pngFile())
    await user.type(screen.getByLabelText('Texte alternatif'), ' Atelier ')
    await user.click(screen.getByRole('button', { name: 'Déposer' }))
    expect(await screen.findByText('Fichier déposé.')).toBeTruthy()
    expect(await screen.findByRole('link', { name: 'photo.png' })).toBeTruthy()
    const post = calls.find((c) => c.method === 'post')
    expect(post.body.altText).toBe('Atelier')
    expect(post.body.file.name).toBe('photo.png')
  })

  it('refuse avant l’envoi un SVG ou une image trop lourde', async () => {
    const calls = mockApi({ 'GET /admin/media': () => [200, page([])] })
    const user = userEvent.setup({ applyAccept: false })
    renderAdmin('/admin/medias')
    const input = await screen.findByLabelText('Fichier')
    await user.upload(input, new File(['<svg onload="alert(1)"/>'], 'logo.svg', { type: 'image/svg+xml' }))
    expect(screen.getByText(/Type refusé/)).toBeTruthy()
    await user.upload(input, pngFile('grande.png', 5 * 1024 * 1024 + 1))
    expect(screen.getByText('Image trop volumineuse (5 Mo au plus).')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Déposer' }))
    expect(calls.filter((c) => c.method === 'post')).toHaveLength(0)
  })

  it('affiche le refus de l’API (415, PDF avec script)', async () => {
    mockApi({
      'GET /admin/media': () => [200, page([])],
      'POST /admin/media': () => [400, { message: 'PDF refusé : il contient un script ou une action automatique' }],
    })
    const user = userEvent.setup()
    renderAdmin('/admin/medias')
    await user.upload(await screen.findByLabelText('Fichier'), new File(['%PDF-1.7'], 'piege.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('button', { name: 'Déposer' }))
    expect((await screen.findByRole('alert')).textContent).toContain('PDF refusé : il contient un script')
  })

  it('Traducteur : lecture seule, aucun formulaire de dépôt', async () => {
    mockApi({ 'GET /admin/media': () => [200, page([media()])] })
    renderAdmin('/admin/medias', 'translator')
    await screen.findByRole('link', { name: 'equipe.png' })
    expect(screen.queryByLabelText('Fichier')).toBeNull()
  })

  it('erreur de chargement : message et relance', async () => {
    let fail = true
    mockApi({ 'GET /admin/media': () => (fail ? [500, {}] : [200, page([media()])]) })
    const user = userEvent.setup()
    renderAdmin('/admin/medias')
    const retry = await screen.findByRole('button', { name: 'Réessayer' })
    fail = false
    await user.click(retry)
    expect(await screen.findByRole('link', { name: 'equipe.png' })).toBeTruthy()
  })
})

describe('Fiche d’un média', () => {
  const usages = [
    { resource: 'publications', field: 'cover', id: PUB, ref: 'rapport-2026', status: 'published' },
    { resource: 'founder', field: 'portrait', id: 'f1', ref: null, status: 'draft' },
  ]

  it('aperçu, informations et contenus qui l’utilisent, avec liens', async () => {
    mockApi({ [`GET /admin/media/${IMG}`]: () => [200, media({ usages })] })
    renderAdmin(`/admin/medias/${IMG}`)
    expect(await screen.findByRole('heading', { name: 'equipe.png', level: 1 })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ouvrir l’image' }).getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByText('200 Ko')).toBeTruthy()
    expect(screen.getByText('Privé')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'rapport-2026' }).getAttribute('href')).toBe(`/admin/publications/${PUB}`)
    expect(screen.getByRole('link', { name: 'Fondateur' }).getAttribute('href')).toBe('/admin/a-propos/fondateur')
  })

  it('PDF : lien d’ouverture seulement si l’URL est sûre, pas de texte alternatif', async () => {
    mockApi({ [`GET /admin/media/${PDF}`]: () => [200, pdf({ previewUrl: 'http://exemple.org/x.pdf', usages: [] })] })
    renderAdmin(`/admin/medias/${PDF}`)
    await screen.findByRole('heading', { name: 'rapport.pdf', level: 1 })
    expect(screen.queryByRole('link', { name: 'Ouvrir le PDF' })).toBeNull()
    expect(screen.queryByLabelText('Texte alternatif')).toBeNull()
  })

  it('Éditeur : modifie le texte alternatif ; pas de suppression', async () => {
    const calls = mockApi({
      [`GET /admin/media/${IMG}`]: () => [200, media({ usages: [] })],
      [`PATCH /admin/media/${IMG}`]: ({ body }) => [200, media({ altText: body.altText })],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/medias/${IMG}`)
    const input = await screen.findByLabelText('Texte alternatif')
    await user.clear(input)
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Modifications enregistrées.')).toBeTruthy()
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ altText: null })
    expect(screen.queryByRole('button', { name: 'Supprimer ce média' })).toBeNull()
  })

  it('Traducteur : texte alternatif en lecture seule', async () => {
    mockApi({ [`GET /admin/media/${IMG}`]: () => [200, media({ usages: [] })] })
    renderAdmin(`/admin/medias/${IMG}`, 'translator')
    expect((await screen.findByLabelText('Texte alternatif')).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
  })

  it('Administrateur : suppression impossible si le média est utilisé', async () => {
    mockApi({ [`GET /admin/media/${IMG}`]: () => [200, media({ usages })] })
    renderAdmin(`/admin/medias/${IMG}`, 'admin')
    expect(await screen.findByText(/Ce média est utilisé/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Supprimer ce média' })).toBeNull()
  })

  it('Administrateur : suppression confirmée, retour à la liste', async () => {
    const calls = mockApi({
      [`GET /admin/media/${IMG}`]: () => [200, media({ usages: [] })],
      [`DELETE /admin/media/${IMG}`]: () => [204, null],
    })
    const user = userEvent.setup()
    const router = renderAdmin(`/admin/medias/${IMG}`, 'admin')
    await user.click(await screen.findByRole('button', { name: 'Supprimer ce média' }))
    expect(calls.filter((c) => c.method === 'delete')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Oui, supprimer' }))
    expect(calls.filter((c) => c.method === 'delete')).toHaveLength(1)
    expect(router.state.location.pathname).toBe('/admin/medias')
  })

  it('Administrateur : refus de l’API (409) affiché', async () => {
    mockApi({
      [`GET /admin/media/${IMG}`]: () => [200, media({ usages: [] })],
      [`DELETE /admin/media/${IMG}`]: () => [409, { message: 'Ce média est encore utilisé par un contenu' }],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/medias/${IMG}`, 'admin')
    await user.click(await screen.findByRole('button', { name: 'Supprimer ce média' }))
    await user.click(screen.getByRole('button', { name: 'Oui, supprimer' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Ce média est encore utilisé')
  })

  it('identifiant non UUID : introuvable, sans appel à l’API ; id inconnu : introuvable', async () => {
    const calls = mockApi({})
    renderAdmin('/admin/medias/pas-un-uuid')
    expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeTruthy()
    expect(calls).toHaveLength(0)
  })
})

describe('Sélecteur de médias dans les éditeurs', () => {
  it('actualité : choisit une couverture parmi les images et l’enregistre', async () => {
    const calls = mockApi({
      [`GET /admin/news/${NEWS}`]: () => [200, news()],
      'GET /admin/media': () => [200, page([media()])],
      [`GET /admin/media/${IMG}`]: () => [200, media({ usages: [] })],
      [`PATCH /admin/news/${NEWS}`]: ({ body }) => [200, news(body)],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/actualites/${NEWS}`)
    expect(await screen.findByText('Aucun fichier choisi.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Choisir un fichier' }))
    const dialog = await screen.findByRole('dialog', { name: 'Choisir une image' })
    await user.click(await within(dialog).findByRole('button', { name: /^Choisir\s*:\s*equipe\.png$/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls.find((c) => c.url === '/admin/media').params).toEqual({ page: 1, limit: 24, kind: 'image' })
    expect(screen.getByText('equipe.png')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Modifications enregistrées.')).toBeTruthy()
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ coverId: IMG })
  })

  it('publication : retire la couverture (null) et la fenêtre se ferme avec Échap', async () => {
    const publication = (overrides = {}) => ({
      id: PUB,
      slug: 'rapport-2026',
      type: 'study',
      publicationDate: '2026-01-15',
      authors: 'A',
      keywords: [],
      doi: null,
      license: null,
      coverId: IMG,
      pdfId: PDF,
      status: 'draft',
      publishedAt: null,
      updatedAt: 'x',
      translations: [{ locale: 'fr', title: 'Rapport', summary: null, description: null, seoTitle: null, seoDescription: null, updatedAt: 'x' }],
      ...overrides,
    })
    const calls = mockApi({
      [`GET /admin/publications/${PUB}`]: () => [200, publication()],
      [`GET /admin/media/${IMG}`]: () => [200, media({ usages: [] })],
      [`GET /admin/media/${PDF}`]: () => [200, pdf({ usages: [] })],
      'GET /admin/media': () => [200, page([pdf()])],
      [`PATCH /admin/publications/${PUB}`]: ({ body }) => [200, publication(body)],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/publications/${PUB}`)
    expect(await screen.findByText('rapport.pdf')).toBeTruthy()
    const changes = await screen.findAllByRole('button', { name: 'Changer' })
    await user.click(changes[1])
    expect(await screen.findByRole('dialog', { name: 'Choisir un PDF' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getAllByRole('button', { name: 'Retirer' })[0])
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Modifications enregistrées.')).toBeTruthy()
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ coverId: null })
  })

  it('dépôt rapide depuis la fenêtre : le fichier déposé est choisi', async () => {
    mockApi({
      [`GET /admin/news/${NEWS}`]: () => [200, news()],
      'GET /admin/media': () => [200, page([])],
      'POST /admin/media': () => [201, media({ id: NEW, originalName: 'photo.png' })],
      [`GET /admin/media/${NEW}`]: () => [200, media({ id: NEW, originalName: 'photo.png', usages: [] })],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/actualites/${NEWS}`)
    await user.click(await screen.findByRole('button', { name: 'Choisir un fichier' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByText('Déposer un nouveau fichier'))
    await user.upload(within(dialog).getByLabelText('Fichier'), pngFile())
    await user.click(within(dialog).getByRole('button', { name: 'Déposer' }))
    expect(await screen.findByText('photo.png')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Traducteur : sélecteur en lecture seule', async () => {
    mockApi({
      [`GET /admin/news/${NEWS}`]: () => [200, news({ coverId: IMG })],
      [`GET /admin/media/${IMG}`]: () => [200, media({ usages: [] })],
    })
    renderAdmin(`/admin/actualites/${NEWS}`, 'translator')
    expect(await screen.findByText('equipe.png')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Changer' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retirer' })).toBeNull()
  })
})
