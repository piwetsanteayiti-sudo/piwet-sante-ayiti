import { screen, within } from '@testing-library/react'
import { renderAt } from '../test/render.jsx'
import { Footer } from './Footer.jsx'
import { usefulLinks } from './navigation.js'

describe('Footer (§ 4.4, maquette p. 9, décision du 23/12/2026)', () => {
  it('affiche les quatre blocs de la maquette : institution, liens utiles, contactez-nous, infolettre', () => {
    renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    for (const name of ['PIWÈT SANTE AYITI', 'Liens utiles', 'Contactez-nous', 'Restez informé(e)']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    }
    expect(screen.queryByRole('heading', { name: 'Nos coordonnées' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Fondateur' })).toBeNull()
  })

  it('coordonnées cliquables au format international (mailto:, tel:)', () => {
    renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    expect(screen.getByRole('link', { name: 'piwetsanteayiti@gmail.com' }).getAttribute('href')).toBe(
      'mailto:piwetsanteayiti@gmail.com',
    )
    expect(screen.getByRole('link', { name: '+(509) 33 84 6346' }).getAttribute('href')).toBe('tel:+50933846346')
    expect(screen.getByRole('link', { name: '+1 (912) 915 1830' }).getAttribute('href')).toBe('tel:+19129151830')
  })

  it('liste les 8 liens utiles de la maquette, dans son ordre (2 colonnes de 4)', () => {
    renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    const section = screen.getByRole('heading', { name: 'Liens utiles' }).closest('section')
    expect(within(section).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/fr',
      '/fr/a-propos',
      '/fr/expertise',
      '/fr/services',
      '/fr/publications',
      '/fr/partenariats',
      '/fr/actualites',
      '/fr/contact',
    ])
    expect(within(section).getByRole('link', { name: 'Contactez-nous' }).getAttribute('href')).toBe('/fr/contact')
  })

  it('ne garde que les liens prévus : les autres pages du menu restent dans le menu et le plan du site', () => {
    const pages = usefulLinks([
      { route: '/contact', label: 'Contact', children: [] },
      { route: null, label: 'Groupe', children: [{ route: '/nouvelle-page', label: 'Nouvelle', children: [] }] },
      { route: '/', label: 'Accueil', children: [] },
    ])
    expect(pages.map((p) => p.route)).toEqual(['/', '/contact'])
  })

  it('logo couleur (carte blanche), signature traduite et présentation de la maquette', () => {
    renderAt('/es', <Footer locale="es" navigation={null} settings={null} />)
    const footer = screen.getByRole('contentinfo')
    const img = footer.querySelector('.footer-logo img')
    expect(img.getAttribute('src')).toMatch(/piwet-sante-ayiti-logo-pied-180.*\.webp/)
    expect(img.getAttribute('srcset')).toMatch(/logo-pied-360.*\.webp 360w/)
    expect(img.getAttribute('alt')).toBe('PIWÈT SANTE AYITI')
    expect(img.closest('a').getAttribute('href')).toBe('/es')
    expect(within(footer).getByText('Por un sistema de salud más eficaz, equitativo y sostenible.')).toBeTruthy()
    expect(within(footer).getByText(/Organización social y técnica sin fines de lucro/)).toBeTruthy()
  })

  it('infolettre inactive : champ et bouton désactivés, « bientôt disponible », aucun formulaire ; active : formulaire', () => {
    const { container, unmount } = renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    const block = screen.getByRole('region', { name: 'Restez informé(e)' })
    expect(within(block).getByText('Inscription bientôt disponible')).toBeTruthy()
    const field = within(block).getByRole('textbox', { name: 'Votre adresse e-mail' })
    expect(field.disabled).toBe(true)
    expect(field.getAttribute('aria-describedby')).toBe(within(block).getByText('Inscription bientôt disponible').id)
    expect(within(block).getByRole('button', { name: 'S’inscrire' }).disabled).toBe(true)
    expect(container.querySelector('form')).toBeNull()
    unmount()

    renderAt(
      '/fr',
      <Footer locale="fr" navigation={null} settings={{ email: null, phones: null, socialLinks: [], newsletterEnabled: true }} />,
    )
    const active = screen.getByRole('region', { name: 'Restez informé(e)' })
    const input = within(active).getByLabelText('Votre adresse e-mail')
    expect(input.disabled).toBe(false)
    expect(input.getAttribute('placeholder')).toBe('Votre adresse e-mail')
    expect(input.closest('form')).toBeTruthy()
  })

  it('barre basse : copyright de l’année en cours, plan du site (aucun lien légal vers une 404), langues', () => {
    renderAt('/ht', <Footer locale="ht" navigation={null} settings={null} />)
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByText(new RegExp(`© ${new Date().getFullYear()} PIWÈT SANTE AYITI`))).toBeTruthy()
    expect(within(footer).getByRole('link', { name: 'Kat sit la' }).getAttribute('href')).toBe('/ht/plan-du-site')
    expect(within(footer).queryByRole('link', { name: /mentions|konfidansyalite|confidentialité/i })).toBeNull()
    // Nom distinct de celui de l'en-tête : deux zones de navigation ne
    // portent jamais le même nom (axe « landmark-unique »).
    expect(within(footer).getByRole('navigation', { name: 'Chwazi lang (anba paj la)' })).toBeTruthy()
    expect(within(footer).queryByRole('navigation', { name: 'Chwazi lang' })).toBeNull()
  })

  it('aucun réseau social sans URL ; les réseaux en base sont affichés', () => {
    const { unmount } = renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    expect(screen.queryByRole('list', { name: 'Réseaux sociaux' })).toBeNull()
    unmount()
    renderAt(
      '/fr',
      <Footer
        locale="fr"
        navigation={null}
        settings={{ email: null, phones: null, socialLinks: [{ network: 'linkedin', url: 'https://www.linkedin.com/company/exemple' }] }}
      />,
    )
    const list = screen.getByRole('list', { name: 'Réseaux sociaux' })
    expect(within(list).getByRole('link').getAttribute('href')).toBe('https://www.linkedin.com/company/exemple')
  })

  it('préfère les coordonnées renvoyées par l’API', () => {
    renderAt(
      '/fr',
      <Footer locale="fr" navigation={null} settings={{ email: 'contact@exemple.org', phones: ['+509 1111 2222'], socialLinks: [] }} />,
    )
    expect(screen.getByRole('link', { name: 'contact@exemple.org' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: '+(509) 33 84 6346' })).toBeNull()
  })
})
