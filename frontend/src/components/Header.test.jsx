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

  it('affiche le menu traduit sans marquage de repli', () => {
    renderHeader('/ht/recherche')
    const nav = screen.getByRole('navigation', { name: 'Navigasyon prensipal' })
    expect(within(nav).getByText('Rechèch').closest('[lang]')).toBeNull()
    expect(within(nav).getByText('Akèy').closest('[lang]')).toBeNull()
  })

  it('propose les quatre langues en conservant la page courante', () => {
    renderHeader('/ht/recherche')
    const switcher = screen.getAllByRole('navigation', { name: 'Chwazi lang' })[0]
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
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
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

  it('ouvre la recherche par la loupe, place le focus dans le champ et la referme par Échap', async () => {
    const user = userEvent.setup()
    renderHeader('/fr')
    const toggle = screen.getByRole('button', { name: 'Rechercher sur le site' })
    expect(toggle.disabled).toBe(false)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById(toggle.getAttribute('aria-controls'))).not.toBeNull()

    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Fermer la recherche' })).toBe(toggle)
    expect(document.activeElement).toBe(screen.getByRole('searchbox'))

    await user.keyboard('{Escape}')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
  })

  it('envoie la saisie vers la page de résultats de la langue courante, puis referme le panneau', async () => {
    const user = userEvent.setup()
    const { router } = renderHeader('/ht/expertise')
    const toggle = screen.getByRole('button', { name: 'Chèche sou sit la' })
    await user.click(toggle)
    await user.type(screen.getByRole('searchbox'), '  rechèch  ')
    await user.click(screen.getByRole('button', { name: 'Chèche' }))
    expect(router.state.location.pathname).toBe('/ht/rechercher')
    expect(router.state.location.search).toBe('?q=rech%C3%A8ch')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('formulaire GET vers /:lang/rechercher (fonctionne sans JavaScript), saisie limitée à 100 caractères', () => {
    renderHeader('/es')
    const form = screen.getByRole('search')
    expect(form.getAttribute('method')).toBe('get')
    expect(form.getAttribute('action')).toBe('/es/rechercher')
    const input = within(form).getByRole('searchbox')
    expect(input.getAttribute('name')).toBe('q')
    expect(input.getAttribute('maxlength')).toBe('100')
  })

  it('le sélecteur de langue ne recopie pas l’ancre de l’adresse (jeton de l’infolettre, M8)', () => {
    renderHeader('/fr/infolettre/confirmation?x=1#jeton=secret')
    const switcher = screen.getAllByRole('navigation', { name: 'Choisir la langue' })[0]
    const hrefs = within(switcher).getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(hrefs).toEqual([
      '/ht/infolettre/confirmation?x=1',
      '/fr/infolettre/confirmation?x=1',
      '/es/infolettre/confirmation?x=1',
      '/en/infolettre/confirmation?x=1',
    ])
  })
})
