import { act } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router'
import i18n from '../i18n/index.js'
import { LanguageSwitcher } from './LanguageSwitcher.jsx'

const instance = i18n.cloneInstance({ lng: 'fr' })
const app = (url) => (
  <I18nextProvider i18n={instance}>
    <MemoryRouter initialEntries={[url]}>
      <LanguageSwitcher locale="fr" />
    </MemoryRouter>
  </I18nextProvider>
)
const hrefs = (container) => [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))

describe('LanguageSwitcher (ANO-07)', () => {
  it('page pré-rendue sans filtres, ouverte avec filtres : les liens reçoivent les filtres après l’hydratation', async () => {
    const container = document.createElement('div')
    // HTML du build : la page de liste, sans chaîne de requête.
    container.innerHTML = renderToString(app('/fr/publications'))
    expect(hrefs(container)).toEqual(['/ht/publications', '/fr/publications', '/es/publications', '/en/publications'])
    const onRecoverableError = vi.fn()
    let root
    await act(async () => {
      root = hydrateRoot(container, app('/fr/publications?category=study&year=2025'), { onRecoverableError })
    })
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(hrefs(container)).toEqual([
      '/ht/publications?category=study&year=2025',
      '/fr/publications?category=study&year=2025',
      '/es/publications?category=study&year=2025',
      '/en/publications?category=study&year=2025',
    ])
    act(() => root.unmount())
  })

  it('rendu client hors hydratation : filtres présents dès le premier rendu, ancre jamais recopiée', () => {
    const container = document.createElement('div')
    const root = createRoot(container)
    act(() => root.render(app('/fr/rechercher?q=sant%C3%A9#jeton=secret')))
    expect(hrefs(container)[3]).toBe('/en/rechercher?q=sant%C3%A9')
    act(() => root.unmount())
  })
})
