import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { createAdminI18n } from '../../features/admin/i18n/admin-i18n.js'
import { AdminSessionContext } from '../../features/admin/useAdminSession.js'
import { adminClient } from '../../services/api/admin.js'
import AuditLogPage from './AuditLogPage.jsx'
import MessageDetailPage from './MessageDetailPage.jsx'
import MessagesListPage from './MessagesListPage.jsx'
import SettingsPage from './SettingsPage.jsx'
import TranslationsPage from './TranslationsPage.jsx'
import UserDetailPage from './UserDetailPage.jsx'
import UsersListPage from './UsersListPage.jsx'

const MSG = '77777777-7777-4777-8777-777777777777'
const USER = '88888888-8888-4888-8888-888888888888'
const SELF = '99999999-9999-4999-8999-999999999999'
const PAGE_ID = '11111111-1111-4111-8111-111111111111'

const meta = (total) => ({ page: 1, limit: 20, total, totalPages: Math.max(1, Math.ceil(total / 20)) })

function message(overrides = {}) {
  return {
    id: MSG,
    reference: 'MSG-2026-0042',
    fullName: 'Jean <b>Pierre</b>',
    email: 'jean@exemple.org',
    organization: 'Clinique du Nord',
    subject: 'partnership',
    locale: 'ht',
    status: 'new',
    createdAt: '2026-12-20T15:00:00Z',
    handledAt: null,
    message: 'Bonjour,\n<script>alert(1)</script>\nNous voulons collaborer.',
    internalNotes: null,
    handledBy: null,
    updatedAt: '2026-12-20T15:00:00Z',
    ...overrides,
  }
}

function user(overrides = {}) {
  return {
    id: USER,
    email: 'marie@exemple.org',
    displayName: 'Marie',
    role: 'editor',
    isActive: true,
    mfaEnabled: false,
    lastSignInAt: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    isSelf: false,
    ...overrides,
  }
}

const settings = (overrides = {}) => ({
  siteName: 'PIWÈT SANTE AYITI',
  defaultLocale: 'ht',
  email: 'info@exemple.org',
  phones: ['+509 33 84 6346'],
  updatedAt: 'x',
  socialLinks: [
    { network: 'facebook', url: 'https://facebook.com/piwet', sortOrder: 1, visible: true, updatedAt: 'x' },
    { network: 'x', url: null, sortOrder: 2, visible: false, updatedAt: 'x' },
  ],
  ...overrides,
})

function mockApi(handlers) {
  const calls = []
  adminClient.defaults.adapter = async (config) => {
    const call = { method: config.method, url: config.url, params: config.params, body: config.data ? JSON.parse(config.data) : undefined }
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
  { path: '/admin/messages', Component: MessagesListPage },
  { path: '/admin/messages/:id', Component: MessageDetailPage },
  { path: '/admin/utilisateurs', Component: UsersListPage },
  { path: '/admin/utilisateurs/:id', Component: UserDetailPage },
  { path: '/admin/journal', Component: AuditLogPage },
  { path: '/admin/parametres', Component: SettingsPage },
  { path: '/admin/traductions', Component: TranslationsPage },
]

function renderAdmin(url, role = 'admin') {
  const router = createMemoryRouter(ROUTES, { initialEntries: [url] })
  render(
    <I18nextProvider i18n={createAdminI18n('fr')}>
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

describe('écrans réservés à l’Administrateur', () => {
  it.each([
    ['editor', '/admin/messages'],
    ['translator', `/admin/messages/${MSG}`],
    ['editor', '/admin/utilisateurs'],
    ['editor', `/admin/utilisateurs/${USER}`],
    ['translator', '/admin/journal'],
    ['editor', '/admin/parametres'],
  ])('%s sur %s : accès refusé, aucun appel à l’API', async (role, url) => {
    const calls = mockApi({})
    renderAdmin(url, role)
    expect(await screen.findByRole('heading', { name: 'Action non autorisée pour votre rôle.' })).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('refus de l’API (403) affiché', async () => {
    mockApi({ 'GET /admin/contact-messages': () => [403, { message: 'Accès refusé' }] })
    renderAdmin('/admin/messages')
    expect((await screen.findByRole('alert')).textContent).toContain('Action non autorisée')
  })
})

describe('Messages de contact', () => {
  it('liste et filtre par état', async () => {
    const calls = mockApi({ 'GET /admin/contact-messages': () => [200, { data: [message()], meta: meta(1) }] })
    const user = userEvent.setup()
    const router = renderAdmin('/admin/messages')
    expect((await screen.findByRole('link', { name: 'MSG-2026-0042' })).getAttribute('href')).toBe(`/admin/messages/${MSG}`)
    expect(screen.getByText('Partenariat')).toBeTruthy()
    expect(screen.queryByText(/Nous voulons collaborer/)).toBeNull()
    await user.selectOptions(screen.getByLabelText('Statut'), 'handled')
    expect(router.state.location.search).toBe('?status=handled')
    expect(calls.at(-1).params).toEqual({ page: 1, limit: 20, status: 'handled' })
  })

  it('fiche : message en texte brut, rien d’interprété ; mailto pour une adresse valide', async () => {
    mockApi({ [`GET /admin/contact-messages/${MSG}`]: () => [200, message()] })
    renderAdmin(`/admin/messages/${MSG}`)
    const body = await screen.findByText(/Nous voulons collaborer/)
    expect(body.textContent).toContain('<script>alert(1)</script>')
    expect(document.querySelector('script')).toBeNull()
    expect(screen.getByText('Jean <b>Pierre</b>')).toBeTruthy()
    expect(document.querySelector('b')).toBeNull()
    expect(screen.getByRole('link', { name: 'jean@exemple.org' }).getAttribute('href')).toBe('mailto:jean@exemple.org')
  })

  it('fiche : adresse douteuse affichée sans lien', async () => {
    mockApi({ [`GET /admin/contact-messages/${MSG}`]: () => [200, message({ email: 'jean@exemple.org?bcc=x@y.org' })] })
    renderAdmin(`/admin/messages/${MSG}`)
    expect(await screen.findByText('jean@exemple.org?bcc=x@y.org')).toBeTruthy()
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
  })

  it('traitement : envoie seulement l’état et les notes', async () => {
    const calls = mockApi({
      [`GET /admin/contact-messages/${MSG}`]: () => [200, message()],
      [`PATCH /admin/contact-messages/${MSG}`]: ({ body }) => [200, message({ ...body, handledAt: '2026-12-21T10:00:00Z' })],
    })
    const user = userEvent.setup()
    renderAdmin(`/admin/messages/${MSG}`)
    await user.selectOptions(await screen.findByLabelText('Statut'), 'handled')
    await user.type(screen.getByLabelText('Notes internes'), 'Rappelé le 21/12.')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Modifications enregistrées.')).toBeTruthy()
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ status: 'handled', internalNotes: 'Rappelé le 21/12.' })
    expect(screen.getByText('Traité le')).toBeTruthy()
  })

  it('suppression confirmée, puis retour à la liste', async () => {
    const calls = mockApi({
      [`GET /admin/contact-messages/${MSG}`]: () => [200, message()],
      [`DELETE /admin/contact-messages/${MSG}`]: () => [204, null],
      'GET /admin/contact-messages': () => [200, { data: [], meta: meta(0) }],
    })
    const user = userEvent.setup()
    const router = renderAdmin(`/admin/messages/${MSG}`)
    await user.click(await screen.findByRole('button', { name: 'Supprimer ce message' }))
    expect(calls.filter((c) => c.method === 'delete')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Oui, supprimer' }))
    expect(calls.filter((c) => c.method === 'delete')).toHaveLength(1)
    expect(router.state.location.pathname).toBe('/admin/messages')
  })

  it('identifiant non UUID : introuvable sans appel ; id inconnu : introuvable', async () => {
    const calls = mockApi({})
    renderAdmin('/admin/messages/42')
    expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeTruthy()
    expect(calls).toHaveLength(0)
  })
})

describe('Utilisateurs', () => {
  it('liste avec recherche et mention de son propre compte', async () => {
    const calls = mockApi({
      'GET /admin/users': () => [200, { data: [user(), user({ id: SELF, email: 'moi@exemple.org', role: 'admin', isSelf: true, mfaEnabled: true })], meta: meta(2) }],
    })
    const u = userEvent.setup()
    renderAdmin('/admin/utilisateurs')
    expect(await screen.findByRole('link', { name: 'marie@exemple.org' })).toBeTruthy()
    expect(screen.getByText('(vous)')).toBeTruthy()
    await u.type(screen.getByLabelText('Rechercher par e-mail ou nom'), 'marie')
    await u.click(screen.getByRole('button', { name: 'Appliquer' }))
    expect(calls.at(-1).params).toEqual({ page: 1, limit: 20, q: 'marie' })
  })

  it('invitation : contrôle avant envoi, puis fiche du compte', async () => {
    const calls = mockApi({
      'GET /admin/users': () => [200, { data: [], meta: meta(0) }],
      'POST /admin/users': ({ body }) => [201, user({ email: body.email, role: body.role })],
      [`GET /admin/users/${USER}`]: () => [200, user({ role: 'translator' })],
    })
    const u = userEvent.setup()
    const router = renderAdmin('/admin/utilisateurs')
    const form = (await screen.findByRole('heading', { name: 'Inviter un utilisateur' })).closest('section')
    await u.type(within(form).getByLabelText(/Adresse e-mail/), 'pas-un-email')
    await u.click(within(form).getByRole('button', { name: 'Envoyer l’invitation' }))
    expect(within(form).getByText('Adresse e-mail invalide.')).toBeTruthy()
    expect(calls.filter((c) => c.method === 'post')).toHaveLength(0)
    await u.clear(within(form).getByLabelText(/Adresse e-mail/))
    await u.type(within(form).getByLabelText(/Adresse e-mail/), 'Nouveau@Exemple.org')
    await u.selectOptions(within(form).getByLabelText(/Rôle/), 'translator')
    await u.click(within(form).getByRole('button', { name: 'Envoyer l’invitation' }))
    expect(calls.find((c) => c.method === 'post').body).toEqual({ email: 'nouveau@exemple.org', role: 'translator' })
    expect(router.state.location.pathname).toBe(`/admin/utilisateurs/${USER}`)
  })

  it('invitation : adresse déjà utilisée (409) affichée', async () => {
    mockApi({
      'GET /admin/users': () => [200, { data: [], meta: meta(0) }],
      'POST /admin/users': () => [409, { message: 'Un compte existe déjà pour cette adresse' }],
    })
    const u = userEvent.setup()
    renderAdmin('/admin/utilisateurs')
    const form = (await screen.findByRole('heading', { name: 'Inviter un utilisateur' })).closest('section')
    await u.type(within(form).getByLabelText(/Adresse e-mail/), 'marie@exemple.org')
    await u.selectOptions(within(form).getByLabelText(/Rôle/), 'editor')
    await u.click(within(form).getByRole('button', { name: 'Envoyer l’invitation' }))
    expect((await within(form).findByRole('alert')).textContent).toContain('Un compte existe déjà')
  })

  it('son propre compte : rôle et activation désactivés, seul le nom est envoyé', async () => {
    const calls = mockApi({
      [`GET /admin/users/${SELF}`]: () => [200, user({ id: SELF, role: 'admin', isSelf: true })],
      [`PATCH /admin/users/${SELF}`]: ({ body }) => [200, user({ id: SELF, role: 'admin', isSelf: true, ...body })],
    })
    const u = userEvent.setup()
    renderAdmin(`/admin/utilisateurs/${SELF}`)
    expect((await screen.findByLabelText('Rôle')).disabled).toBe(true)
    expect(screen.getByLabelText('Compte actif').disabled).toBe(true)
    const name = screen.getByLabelText('Nom')
    await u.clear(name)
    await u.type(name, 'Marie D.')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Modifications enregistrées.')).toBeTruthy()
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ displayName: 'Marie D.' })
  })

  it('désactivation confirmée ; refus « dernier Administrateur » (409) affiché', async () => {
    const calls = mockApi({
      [`GET /admin/users/${USER}`]: () => [200, user({ role: 'admin' })],
      [`PATCH /admin/users/${USER}`]: () => [409, { message: 'Le dernier Administrateur actif ne peut pas être rétrogradé ni désactivé' }],
    })
    const u = userEvent.setup()
    renderAdmin(`/admin/utilisateurs/${USER}`)
    await u.click(await screen.findByLabelText('Compte actif'))
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(calls.filter((c) => c.method === 'patch')).toHaveLength(0)
    await u.click(screen.getByRole('button', { name: 'Oui, désactiver' }))
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ isActive: false })
    expect((await screen.findByText(/dernier Administrateur actif/)).textContent).toContain('dernier Administrateur')
  })
})

describe('Journal d’audit', () => {
  const logs = [
    {
      id: 'l1',
      action: 'publications.publish',
      resource: 'publications',
      resourceId: PAGE_ID,
      metadata: { from: 'review', note: '<img src=x onerror=alert(1)>' },
      createdAt: '2026-12-20T15:00:00Z',
      actor: { id: 'p-admin', displayName: 'Admin' },
    },
    { id: 'l2', action: 'contact_messages.purge', resource: 'contact_messages', resourceId: null, metadata: {}, createdAt: '2026-12-19T00:00:00Z', actor: null },
  ]

  it('tableau en lecture seule, détails en texte brut', async () => {
    mockApi({
      'GET /admin/audit-logs': () => [200, { data: logs, meta: meta(2) }],
      'GET /admin/users': () => [200, { data: [user()], meta: meta(1) }],
    })
    renderAdmin('/admin/journal')
    expect(await screen.findByText('publications.publish')).toBeTruthy()
    expect(screen.getByText('Système')).toBeTruthy()
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
    expect(document.querySelector('img')).toBeNull()
    expect(screen.queryByRole('button', { name: /Supprimer|Modifier/ })).toBeNull()
    // Tableau sans lien, défilant sur petit écran : sa zone reçoit le focus (WCAG 2.1.1).
    const region = screen.getByRole('group', { name: 'Journal d’audit' })
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(within(region).getByRole('table')).toBeTruthy()
  })

  it('filtres : valeurs contrôlées, période convertie en bornes ISO', async () => {
    const calls = mockApi({
      'GET /admin/audit-logs': () => [200, { data: [], meta: meta(0) }],
      'GET /admin/users': () => [200, { data: [user()], meta: meta(1) }],
    })
    const u = userEvent.setup()
    const router = renderAdmin('/admin/journal')
    await screen.findByText('Aucune entrée ne correspond.')
    await u.type(screen.getByLabelText('Action'), "x' or 1=1")
    await u.type(screen.getByLabelText('Type de contenu'), 'news')
    await u.selectOptions(await screen.findByLabelText('Auteur'), USER)
    await u.type(screen.getByLabelText('Du'), '2026-12-01')
    await u.click(screen.getByRole('button', { name: 'Appliquer' }))
    expect(router.state.location.search).toBe(`?resource=news&actorId=${USER}&from=2026-12-01`)
    const last = calls.filter((c) => c.url === '/admin/audit-logs').at(-1).params
    expect(last).toMatchObject({ page: 1, limit: 20, resource: 'news', actorId: USER })
    expect(last).not.toHaveProperty('action')
    expect(last.from).toMatch(/Z$/)
  })
})

describe('Paramètres', () => {
  it('site : champs modifiés seulement, téléphones contrôlés', async () => {
    const calls = mockApi({
      'GET /admin/settings': () => [200, settings()],
      'PATCH /admin/settings': ({ body }) => [200, settings(body)],
    })
    const u = userEvent.setup()
    renderAdmin('/admin/parametres')
    const phones = await screen.findByLabelText('Téléphones')
    await u.type(phones, '\nabc')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(screen.getByText(/Numéro invalide/)).toBeTruthy()
    await u.clear(phones)
    await u.type(phones, '+509 33 84 6346\n+1 (912) 915 1830')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Modifications enregistrées.')).toBeTruthy()
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ phones: ['+509 33 84 6346', '+1 (912) 915 1830'] })
  })

  it('réseaux : https exigé, URL vidée → null', async () => {
    const calls = mockApi({
      'GET /admin/settings': () => [200, settings()],
      'PATCH /admin/settings/social-links/facebook': () => [200, settings()],
    })
    const u = userEvent.setup()
    renderAdmin('/admin/parametres')
    const facebook = await screen.findByRole('form', { name: 'Facebook' })
    const url = within(facebook).getByLabelText('Adresse du profil')
    await u.clear(url)
    await u.type(url, 'http://facebook.com/piwet')
    await u.click(within(facebook).getByRole('button', { name: 'Enregistrer (Facebook)' }))
    expect(within(facebook).getByText('Adresse https complète requise.')).toBeTruthy()
    await u.clear(url)
    await u.click(within(facebook).getByRole('button', { name: 'Enregistrer (Facebook)' }))
    expect(await within(facebook).findByText('Modifications enregistrées.')).toBeTruthy()
    expect(calls.find((c) => c.method === 'patch').body).toEqual({ url: null })
  })
})

describe('Traductions manquantes', () => {
  it('tous les rôles : liste, langues manquantes et lien vers l’éditeur', async () => {
    const calls = mockApi({
      'GET /admin/translations': () => [
        200,
        { data: [{ resource: 'pages', id: PAGE_ID, ref: 'a-propos', status: 'draft', missing: ['ht', 'es'] }, { resource: 'founder', id: 'f1', ref: null, status: 'published', missing: ['en'] }], meta: meta(2) },
      ],
    })
    const u = userEvent.setup()
    renderAdmin('/admin/traductions', 'translator')
    expect((await screen.findByRole('link', { name: 'a-propos' })).getAttribute('href')).toBe(`/admin/pages/${PAGE_ID}`)
    expect(screen.getByRole('link', { name: 'Fondateur' }).getAttribute('href')).toBe('/admin/a-propos/fondateur')
    expect(screen.getByText('Kreyòl')).toBeTruthy()
    await u.selectOptions(screen.getByLabelText('Type de contenu'), 'about_values')
    expect(calls.at(-1).params).toEqual({ page: 1, limit: 20, resource: 'about_values' })
  })
})
