import { screen, within } from '@testing-library/react'
import { renderAt } from '../test/render.jsx'
import { ContactCta } from './ContactCta.jsx'

describe('ContactCta (§ 10.4, ANO-02)', () => {
  it('région nommée par son titre, texte et lien vers le contact de la langue', () => {
    renderAt('/fr/a-propos', <ContactCta locale="fr" />)
    const region = screen.getByRole('region', { name: 'Une question, un projet ?' })
    expect(within(region).getByRole('heading', { level: 2 })).toBeTruthy()
    expect(within(region).getByRole('link', { name: 'Nous contacter' }).getAttribute('href')).toBe('/fr/contact')
  })

  it('titre propre à la page et lien localisé', () => {
    renderAt('/en/expertise/x', <ContactCta locale="en" titleKey="expertise.ctaTitle" />)
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/en/contact')
  })
})
