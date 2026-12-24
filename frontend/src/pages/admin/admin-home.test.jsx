import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { createAdminI18n } from '../../features/admin/i18n/admin-i18n.js'
import { adminClient } from '../../services/api/admin.js'
import { renderAt } from '../../test/render.jsx'
import AdminHomePage from './AdminHomePage.jsx'

const DASHBOARD = {
  content: {
    pages: { draft: 2, review: 0, published: 8, archived: 1, total: 11 },
    news: { draft: 1, review: 1, published: 4, archived: 0, total: 6 },
  },
  translations: { incomplete: 3, byResource: { pages: 2, news: 1 } },
}

function renderDashboard(lng = 'fr') {
  const i18n = createAdminI18n(lng)
  return renderAt('/admin', null, {
    routes: [
      {
        path: '/admin',
        element: (
          <I18nextProvider i18n={i18n}>
            <AdminHomePage />
          </I18nextProvider>
        ),
      },
    ],
  })
}

afterEach(() => {
  delete adminClient.defaults.adapter
})

describe('Tableau de bord', () => {
  it('affiche les nombres par statut et les traductions incomplètes', async () => {
    adminClient.defaults.adapter = async (config) => ({ status: 200, data: DASHBOARD, headers: {}, config })
    renderDashboard()
    const table = await screen.findByRole('table')
    const pagesRow = within(table).getByRole('row', { name: /^Pages/ })
    expect(within(pagesRow).getAllByRole('cell').map((c) => c.textContent)).toEqual(['2', '0', '8', '1', '11', '2'])
    expect(screen.getByText('Contenus à compléter : 3')).toBeTruthy()
    // Le tableau défile sur petit écran sans contenir de lien : sa zone reçoit le focus (WCAG 2.1.1).
    const region = screen.getByRole('group', { name: 'Contenus par statut' })
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(region.contains(table)).toBe(true)
    // Pas de bloc messages : l'API ne l'envoie qu'à l'Administrateur.
    expect(screen.queryByText('Messages de contact')).toBeNull()
  })

  it('affiche les messages de contact quand l’API les renvoie (Administrateur)', async () => {
    const data = { ...DASHBOARD, messages: { new: 4, in_progress: 1, handled: 7, archived: 2, total: 14 } }
    adminClient.defaults.adapter = async (config) => ({ status: 200, data, headers: {}, config })
    renderDashboard('ht')
    expect(await screen.findByText('Mesaj kontak')).toBeTruthy()
    expect(screen.getByText('Nouvo : 4')).toBeTruthy()
  })

  it('erreur de l’API : message et relance', async () => {
    let calls = 0
    adminClient.defaults.adapter = async (config) => {
      calls += 1
      if (calls === 1) {
        const error = new Error('HTTP 500')
        error.response = { status: 500, data: {}, headers: {}, config }
        throw error
      }
      return { status: 200, data: DASHBOARD, headers: {}, config }
    }
    const user = userEvent.setup()
    renderDashboard()
    expect(await screen.findByText('Les données n’ont pas pu être chargées.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('table')).toBeTruthy()
  })

  it('ignore les valeurs non numériques', async () => {
    const data = { content: { pages: { draft: 'x', review: -3, published: null, archived: 1.7, total: 1 } }, translations: {} }
    adminClient.defaults.adapter = async (config) => ({ status: 200, data, headers: {}, config })
    renderDashboard()
    const row = within(await screen.findByRole('table')).getByRole('row', { name: /^Pages/ })
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['0', '0', '0', '1', '1', '0'])
  })
})
