import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderAt } from '../test/render.jsx'
import { Header } from './Header.jsx'

function renderHeader(url, props = {}) {
  const locale = url.split('/')[1]
  return renderAt(url, <Header locale={locale} navigation={null} socialLinks={[]} {...props} />)
}

describe('Header', () => {
  it('affiche le bouton de contact dans la langue de la page', () => {
    renderHeader('/ht/recherche')
    // Rubrique du menu et bouton principal portent le même libellé en HT.
    const links = screen.getAllByRole('link', { name: 'Kontakte Nou' })
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/ht/contact', '/ht/contact'])
    expect(links.some((link) => link.classList.contains('button-cta'))).toBe(true)
  })

  it('marque lang="fr" les libellés du menu affichés en repli', () => {
    renderHeader('/ht/recherche')
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getByText('Rechèch').closest('[lang]')).toBeNull()
    expect(within(nav).getByText('Accueil').getAttribute('lang')).toBe('fr')
  })

  it('propose les quatre langues en conservant la page courante', () => {
    renderHeader('/ht/recherche')
    const switcher = screen.getAllByRole('navigation', { name: 'Choisir la langue' })[0]
    const hrefs = within(switcher)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
    expect(hrefs).toEqual(['/ht/recherche', '/fr/recherche', '/es/recherche', '/en/recherche'])
    expect(within(switcher).getByRole('link', { name: 'Kreyòl' }).getAttribute('aria-current')).toBe('true')
  })

  it('ouvre et ferme le menu mobile (bouton, puis Échap)', async () => {
    const user = userEvent.setup()
    renderHeader('/fr')
    const toggle = screen.getByRole('button', { name: 'Ouvrir le menu' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Fermer le menu' })).toBe(toggle)

    await user.keyboard('{Escape}')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('referme le menu mobile au changement de page', async () => {
    const user = userEvent.setup()
    const { router } = renderHeader('/fr')
    const toggle = screen.getByRole('button', { name: 'Ouvrir le menu' })
    await user.click(toggle)
    await user.click(screen.getByRole('link', { name: 'Nos services' }))
    expect(router.state.location.pathname).toBe('/fr/services')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('utilise le menu de l’API quand il est disponible', () => {
    renderHeader('/en', {
      navigation: [
        { route: '/', label: 'Home', locale: 'en', fallback: false, children: [] },
        { route: '/contact', label: 'Contact', locale: 'fr', fallback: true, children: [] },
      ],
    })
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/en',
      '/en/contact',
    ])
    expect(within(nav).getByText('Contact').getAttribute('lang')).toBe('fr')
  })

  it('n’affiche aucun bloc de réseaux sociaux sans URL', () => {
    renderHeader('/fr')
    expect(screen.queryByRole('list', { name: 'Réseaux sociaux' })).toBeNull()
  })

  it('a un lien d’évitement vers le contenu principal', () => {
    renderHeader('/fr')
    expect(screen.getByRole('link', { name: 'Aller au contenu principal' }).getAttribute('href')).toBe(
      '#contenu',
    )
  })
})
