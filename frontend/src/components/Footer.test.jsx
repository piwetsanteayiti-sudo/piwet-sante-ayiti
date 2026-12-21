import { screen } from '@testing-library/react'
import { renderAt } from '../test/render.jsx'
import { Footer } from './Footer.jsx'

describe('Footer (§ 4.4)', () => {
  it('affiche les quatre blocs et les coordonnées par défaut', () => {
    renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    for (const name of ['PIWÈT SANTE AYITI', 'Liens utiles', 'Contactez-nous', 'Fondateur']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    }
    expect(screen.getByRole('link', { name: 'piwetsanteayiti@gmail.com' }).getAttribute('href')).toBe(
      'mailto:piwetsanteayiti@gmail.com',
    )
    expect(screen.getByRole('link', { name: '+(509) 33 84 6346' }).getAttribute('href')).toBe(
      'tel:+50933846346',
    )
    expect(screen.getByRole('link', { name: '+1 (912) 915 1830' }).getAttribute('href')).toBe(
      'tel:+19129151830',
    )
  })

  it('affiche le logo PNG blanc, la signature et la présentation (maquette)', () => {
    renderAt('/es', <Footer locale="es" navigation={null} settings={null} />)
    const footer = screen.getByRole('contentinfo')
    const img = footer.querySelector('.footer-logo img')
    expect(img.getAttribute('src')).toMatch(/piwet-sante-ayiti-logo-blanc-200.*\.png/)
    expect(img.getAttribute('srcset')).toMatch(/logo-blanc-400.*\.png 400w/)
    expect(img.getAttribute('alt')).toBe('PIWÈT SANTE AYITI')
    expect(img.closest('a').getAttribute('href')).toBe('/es')
    // Signature de marque en créole, marquée comme telle sur une page espagnole.
    expect(screen.getByText('Pou yon sistèm sante pi efikas, ekitab ak dirab.').getAttribute('lang')).toBe('ht')
    expect(screen.getByText(/Organización de consultoría e investigación/)).toBeTruthy()
  })

  it('préfère les coordonnées renvoyées par l’API', () => {
    renderAt(
      '/fr',
      <Footer
        locale="fr"
        navigation={null}
        settings={{ email: 'contact@exemple.org', phones: ['+509 1111 2222'], socialLinks: [] }}
      />,
    )
    expect(screen.getByRole('link', { name: 'contact@exemple.org' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: '+(509) 33 84 6346' })).toBeNull()
  })
})
