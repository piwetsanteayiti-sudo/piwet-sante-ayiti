import { screen, within } from '@testing-library/react'
import { Outlet } from 'react-router'
import { renderAt } from '../test/render.jsx'
import SitemapPage from './SitemapPage.jsx'

function renderWithNavigation(url, navigation) {
  return renderAt(url, null, {
    routes: [
      {
        path: '/:lang',
        element: <Outlet context={{ settings: null, navigation }} />,
        children: [{ path: 'plan-du-site', element: <SitemapPage /> }],
      },
    ],
  })
}

describe('Plan du site (refonte UX/UI, étape 3)', () => {
  it('présente le menu statique : rubriques, regroupements et pages du menu', () => {
    renderWithNavigation('/fr/plan-du-site', null)
    expect(screen.getByRole('heading', { level: 1, name: 'Plan du site' })).toBeTruthy()
    const tree = document.querySelector('.sitemap-tree')
    expect(within(tree).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/fr',
      '/fr/a-propos',
      '/fr/fondateur',
      '/fr/expertise',
      '/fr/services',
      '/fr/publications',
      '/fr/partenariats',
      '/fr/contact',
      '/fr/actualites',
    ])
    // Page « Recherche » fusionnée dans le catalogue (décision du 23/12/2026).
    expect(within(tree).getByRole('link', { name: 'Recherche et publications' }).getAttribute('href')).toBe('/fr/publications')
  })

  it('suit le menu publié de l’API, langue de repli signalée', () => {
    renderWithNavigation('/en/plan-du-site', [
      { route: '/', label: 'Home', locale: 'en', children: [] },
      { route: null, label: 'À propos', locale: 'fr', children: [{ route: '/a-propos', label: 'About us', locale: 'en', children: [] }] },
    ])
    const tree = document.querySelector('.sitemap-tree')
    expect(within(tree).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/en', '/en/a-propos'])
    expect(within(tree).getByText('À propos').getAttribute('lang')).toBe('fr')
  })
})
