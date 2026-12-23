import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { createAdminI18n } from '../../features/admin/i18n/admin-i18n.js'
import { AdminSessionContext } from '../../features/admin/useAdminSession.js'
import { adminClient } from '../../services/api/admin.js'
import NewsletterAdminPage from './NewsletterAdminPage.jsx'

const ID = '70000000-0000-4000-8000-000000000001'
const subscriber = (overrides = {}) => ({
  id: ID,
  email: 'marie@exemple.org',
  locale: 'ht',
  status: 'confirmed',
  consentVersion: 'v1',
  consentAt: '2026-12-01T10:00:00Z',
  confirmedAt: '2026-12-02T10:00:00Z',
  unsubscribedAt: null,
  createdAt: '2026-12-01T10:00:00Z',
  ...overrides,
})
const page = (rows) => ({
  data: rows,
  meta: { page: 1, limit: 20, total: rows.length, totalPages: 1 },
  counts: { pending: 1, confirmed: 2, unsubscribed: 0 },
})

function mockApi(handlers) {
  const calls = []
  adminClient.defaults.adapter = async (config) => {
    const call = { method: config.method, url: config.url, params: config.params, responseType: config.responseType }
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

function renderAdmin(url, role = 'admin') {
  const router = createMemoryRouter([{ path: '/admin/infolettre', Component: NewsletterAdminPage }], { initialEntries: [url] })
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
  vi.restoreAllMocks()
})

describe('Infolettre (/admin/infolettre, M8)', () => {
  it.each(['editor', 'translator'])('%s : accès refusé, aucun appel à l’API', async (role) => {
    const calls = mockApi({})
    renderAdmin('/admin/infolettre', role)
    expect(await screen.findByRole('heading', { name: 'Action non autorisée pour votre rôle.' })).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('liste, compteurs, adresses en texte ; filtre et recherche relus dans l’URL', async () => {
    const calls = mockApi({
      'GET /admin/newsletter': () => [200, page([subscriber(), subscriber({ id: 'x2', email: '<b>pirate</b>@exemple.org', status: 'pending', confirmedAt: null })])],
    })
    const user = userEvent.setup()
    const router = renderAdmin('/admin/infolettre?status=deleted&q=%20marie%20')
    expect(await screen.findByRole('rowheader', { name: 'marie@exemple.org' })).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: '<b>pirate</b>@exemple.org' })).toBeTruthy()
    expect(document.querySelector('table b')).toBeNull()
    expect(within(screen.getByRole('list', { name: 'Abonnés par statut' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '1 En attente de confirmation',
      '2 Confirmé',
      '0 Désabonné',
    ])
    expect(calls[0].params).toEqual({ page: 1, limit: 20, q: 'marie' })
    await user.selectOptions(screen.getByLabelText('Statut'), 'pending')
    expect(router.state.location.search).toBe('?status=pending&q=marie')
    expect(calls.at(-1).params).toEqual({ page: 1, limit: 20, status: 'pending', q: 'marie' })
  })

  it('désabonne après confirmation, puis recharge la liste', async () => {
    const calls = mockApi({
      'GET /admin/newsletter': () => [200, page([subscriber()])],
      [`POST /admin/newsletter/${ID}/unsubscribe`]: () => [200, subscriber({ status: 'unsubscribed' })],
    })
    const user = userEvent.setup()
    renderAdmin('/admin/infolettre')
    await user.click(await screen.findByRole('button', { name: 'Désabonner' }))
    expect(screen.getByRole('group', { name: 'Désabonner marie@exemple.org ?' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Oui, désabonner' }))
    expect(await screen.findByText('Abonné désabonné.')).toBeTruthy()
    expect(calls.filter((c) => c.method === 'post')).toHaveLength(1)
    expect(calls.filter((c) => c.method === 'get').length).toBeGreaterThanOrEqual(2)
  })

  it('suppression annulable ; erreur de l’API affichée', async () => {
    const calls = mockApi({
      'GET /admin/newsletter': () => [200, page([subscriber({ status: 'unsubscribed' })])],
      [`DELETE /admin/newsletter/${ID}`]: () => [404, { message: 'Ressource introuvable' }],
    })
    const user = userEvent.setup()
    renderAdmin('/admin/infolettre')
    await screen.findByRole('rowheader', { name: 'marie@exemple.org' })
    expect(screen.queryByRole('button', { name: 'Désabonner' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(calls.some((c) => c.method === 'delete')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await user.click(screen.getByRole('button', { name: 'Oui, supprimer' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(calls.filter((c) => c.method === 'delete')).toHaveLength(1)
  })

  it('export CSV : téléchargé avec le jeton, proposé à l’enregistrement', async () => {
    const calls = mockApi({
      'GET /admin/newsletter': () => [200, page([subscriber()])],
      'GET /admin/newsletter/export': () => [200, new Blob(['"email"\r\n'], { type: 'text/csv' })],
    })
    URL.createObjectURL = vi.fn(() => 'blob:essai')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const user = userEvent.setup()
    renderAdmin('/admin/infolettre')
    await user.click(await screen.findByRole('button', { name: 'Exporter les abonnés confirmés (CSV)' }))
    expect(await screen.findByText('Export téléchargé.')).toBeTruthy()
    expect(calls.find((c) => c.url === '/admin/newsletter/export').responseType).toBe('blob')
    expect(click).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:essai')
  })
})
