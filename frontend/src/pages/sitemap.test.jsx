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
  it('présente le menu statique : rubriques, regroupements et les 10 pages', () => {
    renderWithNavigation('/fr/plan-du-site', null)
    expect(screen.getByRole('heading', { level: 1, name: 'Plan du site' })).toBeTruthy()
    const tree = document.querySelector('.sitemap-tree')
    expect(within(tree).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/fr',
      '/fr/a-propos',
      '/fr/fondateur',
      '/fr/expertise',
      '/fr/services',
      '/fr/recherche',
      '/fr/publications',
      '/fr/partenariats',
      '/fr/contact',
      '/fr/actualites',
    ])
    expect(within(tree).getByText('Recherche et publications')).toBeTruthy()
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
