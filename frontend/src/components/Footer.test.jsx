import { screen } from '@testing-library/react'
import { renderAt } from '../test/render.jsx'
import { Footer } from './Footer.jsx'

describe('Footer (§ 4.4)', () => {
  it('affiche les quatre blocs et les coordonnées par défaut', () => {
    renderAt('/fr', <Footer locale="fr" navigation={null} settings={null} />)
    for (const name of ['PIWÈT SANTE AYITI', 'Liens utiles', 'Contact', 'Fondateur']) {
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
