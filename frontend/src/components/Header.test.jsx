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
    // La page Contact du menu est dans un sous-menu fermé : seul le bouton est visible.
    const link = screen.getByRole('link', { name: 'Kontakte Nou' })
    expect(link.getAttribute('href')).toBe('/ht/contact')
    expect(link.classList.contains('button-cta')).toBe(true)
  })

  it('présente les 7 rubriques de la maquette, routes séparées (§ 4.2)', () => {
    renderHeader('/fr')
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    const top = within(nav).getAllByRole('listitem').filter((li) => li.parentElement === nav.firstElementChild)
    const labels = top.map((li) => li.firstElementChild.textContent)
    expect(labels).toEqual([
      'Accueil',
      'À propos',
      "Domaines d'expertise",
      'Nos services',
      'Recherche et publications',
      'Partenariats et contact',
      'Actualités',
      'Plus',
    ])
    // Sous-menus fermés : leurs liens ne sont pas atteignables.
    expect(within(nav).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/fr',
      '/fr/expertise',
      '/fr/services',
      '/fr/publications',
      '/fr/actualites',
    ])
    // Page « Recherche » fusionnée : la rubrique mène directement au catalogue.
    expect(within(nav).getByRole('link', { name: 'Recherche et publications' }).getAttribute('href')).toBe('/fr/publications')
  })

  it('ouvre un sous-menu au clavier, puis le referme par Échap en rendant le focus au bouton', async () => {
    const user = userEvent.setup()
    renderHeader('/fr')
    const toggle = screen.getByRole('button', { name: 'À propos' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    const submenu = document.getElementById(toggle.getAttribute('aria-controls'))
    expect(submenu.hidden).toBe(true)

    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(submenu.hidden).toBe(false)
    const links = within(submenu).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/fr/a-propos', '/fr/fondateur'])

    await user.tab()
    expect(document.activeElement).toBe(links[0])
    await user.keyboard('{Escape}')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
  })

  it('ordinateur à la souris : le survol ouvre et referme, le clic épingle le sous-menu', async () => {
    const user = userEvent.setup()
    renderHeader('/fr')
    const toggle = screen.getByRole('button', { name: 'À propos' })
    await user.hover(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    await user.unhover(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    await user.click(toggle)
    await user.unhover(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('un seul sous-menu ouvert à la fois ; un clic ailleurs le referme', async () => {
    const user = userEvent.setup()
    renderHeader('/fr')
    const about = screen.getByRole('button', { name: 'À propos' })
    const contact = screen.getByRole('button', { name: 'Partenariats et contact' })
    await user.click(about)
    await user.click(contact)
    expect(about.getAttribute('aria-expanded')).toBe('false')
    expect(contact.getAttribute('aria-expanded')).toBe('true')
    await user.click(document.body)
    expect(contact.getAttribute('aria-expanded')).toBe('false')
  })

  it('appui sur une autre rubrique : la perte de focus ne replie pas la liste avant le clic (ANO-01)', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const user = userEvent.setup()
    renderHeader('/fr')
    const first = screen.getByRole('button', { name: 'À propos' })
    const second = screen.getByRole('button', { name: 'Partenariats et contact' })
    await user.click(first)
    expect(first.getAttribute('aria-expanded')).toBe('true')
    // Appui sur la 2e rubrique : le focus quitte la 1re pendant l'appui.
    // Ordre du toucher : pointerdown, pointerup, puis focus (souris émulée), clic.
    fireEvent.pointerDown(second)
    fireEvent.pointerUp(second)
    fireEvent.blur(first, { relatedTarget: second })
    expect(first.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(second)
    expect(second.getAttribute('aria-expanded')).toBe('true')
    expect(first.getAttribute('aria-expanded')).toBe('false')
  })

  it('clavier : Tab hors d’un sous-menu le referme toujours', async () => {
    const user = userEvent.setup()
    renderHeader('/fr')
    const first = screen.getByRole('button', { name: 'À propos' })
    first.focus()
    await user.keyboard('{Enter}')
    expect(first.getAttribute('aria-expanded')).toBe('true')
    await user.tab()
    await user.tab()
    await user.tab()
    expect(first.getAttribute('aria-expanded')).toBe('false')
  })

  it('signale la page courante : aria-current sur le lien, filet sur sa rubrique', async () => {
    const user = userEvent.setup()
    renderHeader('/fr/fondateur')
    const toggle = screen.getByRole('button', { name: 'À propos' })
    expect(toggle.classList.contains('is-current')).toBe(true)
    expect(screen.getByRole('button', { name: 'Partenariats et contact' }).classList.contains('is-current')).toBe(false)
    await user.click(toggle)
    const submenu = document.getElementById(toggle.getAttribute('aria-controls'))
    const founder = within(submenu).getAllByRole('link').find((l) => l.getAttribute('href') === '/fr/fondateur')
    expect(founder.getAttribute('aria-current')).toBe('page')
  })

  it('le menu « Plus » (1024–1279 px) reprend les pages des dernières rubriques', async () => {
    const user = userEvent.setup()
    renderHeader('/fr')
    const more = screen.getByRole('button', { name: 'Plus' })
    await user.click(more)
    const submenu = document.getElementById(more.getAttribute('aria-controls'))
    expect(within(submenu).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/fr/partenariats',
      '/fr/contact',
      '/fr/actualites',
    ])
  })

  it('le menu mobile ajoute le sélecteur de langue et le bouton « Kontakte Nou »', async () => {
    const user = userEvent.setup()
    renderHeader('/ht')
    const toggle = screen.getByRole('button', { name: 'Louvri meni an' })
    expect(screen.getAllByRole('navigation', { name: 'Chwazi lang' })).toHaveLength(1)
    await user.click(toggle)
    const panel = document.getElementById(toggle.getAttribute('aria-controls'))
    expect(within(panel).getByRole('navigation', { name: 'Chwazi lang' })).toBeTruthy()
    expect(within(panel).getByRole('link', { name: 'Kontakte Nou' }).classList.contains('button-cta')).toBe(true)
  })

  it('affiche le menu traduit sans marquage de repli', () => {
    renderHeader('/ht/recherche')
    const nav = screen.getByRole('navigation', { name: 'Navigasyon prensipal' })
    expect(within(nav).getByText('Rechèch ak piblikasyon').closest('[lang]')).toBeNull()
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
    // Le focus revient sur le bouton du menu (étape 6, navigation clavier)
    expect(document.activeElement).toBe(toggle)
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
    const panel = document.getElementById(toggle.getAttribute('aria-controls'))
    expect(document.activeElement).toBe(within(panel).getByRole('searchbox'))

    await user.keyboard('{Escape}')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
  })

  it('envoie la saisie vers la page de résultats de la langue courante, puis referme le panneau', async () => {
    const user = userEvent.setup()
    const { router } = renderHeader('/ht/expertise')
    const toggle = screen.getByRole('button', { name: 'Chèche sou sit la' })
    await user.click(toggle)
    const panel = document.getElementById(toggle.getAttribute('aria-controls'))
    await user.type(within(panel).getByRole('searchbox'), '  rechèch  ')
    await user.click(within(panel).getByRole('button', { name: 'Chèche' }))
    expect(router.state.location.pathname).toBe('/ht/rechercher')
    expect(router.state.location.search).toBe('?q=rech%C3%A8ch')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('champ de recherche visible en mode ordinateur, avec le texte indicatif de l’en-tête', () => {
    renderHeader('/fr')
    const input = screen.getByRole('searchbox')
    expect(input.getAttribute('placeholder')).toBe('Rechercher sur le site…')
    expect(within(input.closest('form')).getByRole('button', { name: 'Rechercher' })).toBeTruthy()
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
