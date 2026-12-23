import { screen, within } from '@testing-library/react'
import { renderAt } from '../test/render.jsx'
import { Footer } from './Footer.jsx'
import { usefulLinks } from './navigation.js'

describe('Footer (§ 4.4, maquette, décisions du 22/12/2026)', () => {
  it('affiche les quatre blocs : institution, liens utiles, nos coordonnées, infolettre', () => {
    renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    for (const name of ['PIWÈT SANTE AYITI', 'Liens utiles', 'Nos coordonnées', 'Restez informé(e)']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    }
    // Plus de doublon « Contactez-nous », plus de bloc Fondateur.
    expect(screen.queryByRole('heading', { name: 'Contactez-nous' })).toBeNull()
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

  it('liste les 10 liens utiles dans l’ordre demandé, fondateur compris', () => {
    renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    const section = screen.getByRole('heading', { name: 'Liens utiles' }).closest('section')
    expect(within(section).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/fr',
      '/fr/a-propos',
      '/fr/expertise',
      '/fr/services',
      '/fr/recherche',
      '/fr/publications',
      '/fr/partenariats',
      '/fr/actualites',
      '/fr/contact',
      '/fr/fondateur',
    ])
  })

  it('une page ajoutée au menu par l’administration suit les liens prévus', () => {
    const pages = usefulLinks([
      { route: '/contact', label: 'Contact', children: [] },
      { route: null, label: 'Groupe', children: [{ route: '/nouvelle-page', label: 'Nouvelle', children: [] }] },
      { route: '/', label: 'Accueil', children: [] },
    ])
    expect(pages.map((p) => p.route)).toEqual(['/', '/contact', '/nouvelle-page'])
  })

  it('logo PNG blanc, signature traduite et présentation', () => {
    renderAt('/es', <Footer locale="es" navigation={null} settings={null} />)
    const footer = screen.getByRole('contentinfo')
    const img = footer.querySelector('.footer-logo img')
    expect(img.getAttribute('src')).toMatch(/piwet-sante-ayiti-logo-blanc-200.*\.png/)
    expect(img.getAttribute('srcset')).toMatch(/logo-blanc-400.*\.png 400w/)
    expect(img.getAttribute('alt')).toBe('PIWÈT SANTE AYITI')
    expect(img.closest('a').getAttribute('href')).toBe('/es')
    expect(within(footer).getByText('Por un sistema de salud más eficaz, equitativo y sostenible.')).toBeTruthy()
    expect(within(footer).getByText(/Organización de consultoría e investigación/)).toBeTruthy()
  })

  it('infolettre inactive : « bientôt disponible », aucun champ ; active : formulaire', () => {
    const { unmount } = renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    const block = screen.getByRole('region', { name: 'Restez informé(e)' })
    expect(within(block).getByText('Inscription bientôt disponible')).toBeTruthy()
    expect(within(block).queryByRole('textbox')).toBeNull()
    unmount()

    renderAt(
      '/fr',
      <Footer locale="fr" navigation={null} settings={{ email: null, phones: null, socialLinks: [], newsletterEnabled: true }} />,
    )
    const active = screen.getByRole('region', { name: 'Restez informé(e)' })
    expect(within(active).getByLabelText('Votre adresse e-mail')).toBeTruthy()
  })

  it('barre basse : copyright de l’année en cours, plan du site (aucun lien légal vers une 404), langues', () => {
    renderAt('/ht', <Footer locale="ht" navigation={null} settings={null} />)
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByText(new RegExp(`© ${new Date().getFullYear()} PIWÈT SANTE AYITI`))).toBeTruthy()
    expect(within(footer).getByRole('link', { name: 'Kat sit la' }).getAttribute('href')).toBe('/ht/plan-du-site')
    expect(within(footer).queryByRole('link', { name: /mentions|konfidansyalite|confidentialité/i })).toBeNull()
    expect(within(footer).getByRole('navigation', { name: 'Chwazi lang' })).toBeTruthy()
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
