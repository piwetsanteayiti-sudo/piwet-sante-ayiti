import { screen, within } from '@testing-library/react'
import { renderAt } from '../test/render.jsx'
import { PageBanner } from './PageBanner.jsx'

describe('PageBanner (refonte UX/UI, étape 5)', () => {
  it('région nommée par le H1, fil d’Ariane, chapeau et décor masqué', () => {
    const { container } = renderAt(
      '/fr/expertise',
      <PageBanner
        id="expertise-title"
        crumbs={[{ label: 'Accueil', to: '/fr' }, { label: "Domaines d'expertise" }]}
        title="Domaines d'expertise"
        lead="Une expertise multidisciplinaire."
      />,
    )
    const banner = screen.getByRole('region', { name: "Domaines d'expertise" })
    expect(within(banner).getByRole('heading', { level: 1 }).id).toBe('expertise-title')
    const crumbs = within(banner).getByRole('navigation')
    expect(within(crumbs).getByRole('link', { name: 'Accueil' }).getAttribute('href')).toBe('/fr')
    expect(within(banner).getByText('Une expertise multidisciplinaire.')).toBeTruthy()
    expect(container.querySelector('.page-banner__art').getAttribute('aria-hidden')).toBe('true')
  })

  it('langue du contenu de repli sur le titre et le chapeau', () => {
    renderAt(
      '/ht/a-propos',
      <PageBanner id="about-title" crumbs={[]} title="À propos" titleLang="fr" lead="Texte" leadLang="fr" />,
    )
    expect(screen.getByRole('heading', { level: 1 }).getAttribute('lang')).toBe('fr')
    expect(screen.getByText('Texte').getAttribute('lang')).toBe('fr')
  })
})
