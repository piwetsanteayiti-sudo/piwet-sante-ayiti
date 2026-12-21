import { screen } from '@testing-library/react'
import { renderAt } from '../test/render.jsx'
import AdminLayout from './AdminLayout.jsx'
import PublicLayout from './PublicLayout.jsx'

// Aucun appel réseau dans les tests : l'API « ne répond pas ».
vi.mock('../hooks/useSiteData.js', () => ({
  useSiteData: () => ({ settings: null, navigation: null }),
}))

const page = <h1>Contenu de la page</h1>

describe('PublicLayout', () => {
  const routes = [{ path: '/:lang/*', element: <PublicLayout />, children: [{ path: '*', element: page }] }]

  it('affiche la page pour une langue connue et mémorise la langue', async () => {
    renderAt('/es/contact', null, { routes })
    expect(screen.getByRole('heading', { name: 'Contenu de la page' })).toBeTruthy()
    expect(screen.getByRole('main').id).toBe('contenu')
    expect(window.localStorage.getItem('piwet.locale')).toBe('es')
  })

  it('affiche la page 404 pour une langue inconnue, sans rendre la page', () => {
    renderAt('/de/contact', null, { routes })
    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeTruthy()
    expect(screen.queryByText('Contenu de la page')).toBeNull()
  })
})

describe('AdminLayout (garde de navigation, squelette M0)', () => {
  it('n’affiche jamais le contenu admin sans session', () => {
    const routes = [
      { path: '/admin', element: <AdminLayout />, children: [{ index: true, element: <h1>Tableau secret</h1> }] },
    ]
    renderAt('/admin', null, { routes })
    expect(screen.getByRole('heading', { name: 'Connexion requise' })).toBeTruthy()
    expect(screen.queryByText('Tableau secret')).toBeNull()
  })
})
