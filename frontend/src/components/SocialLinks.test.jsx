import { screen } from '@testing-library/react'
import { renderAt } from '../test/render.jsx'
import { SocialLinks } from './SocialLinks.jsx'

describe('SocialLinks (CLAUDE.md règle 5 : https seulement)', () => {
  it('n’affiche que les liens https de réseaux connus, ouverts sans opener', () => {
    renderAt(
      '/fr',
      <SocialLinks
        links={[
          { network: 'facebook', url: 'https://facebook.com/piwet' },
          { network: 'instagram', url: 'http://instagram.com/piwet' },
          { network: 'x', url: 'javascript:alert(1)' },
          { network: 'linkedin', url: 'https://linkedin.com/x y' },
          { network: 'inconnu', url: 'https://exemple.org' },
        ]}
      />,
    )
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe('https://facebook.com/piwet')
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByText('Facebook')).toBeTruthy()
  })
})
