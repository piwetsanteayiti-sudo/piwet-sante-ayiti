import { act } from 'react'
import { hydrateRoot, createRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { useHydratedSearchParams } from './useHydratedSearchParams.js'

function Probe() {
  return <p>q={useHydratedSearchParams().get('q') ?? ''}</p>
}
const app = (url) => (
  <MemoryRouter initialEntries={[url]}>
    <Probe />
  </MemoryRouter>
)

describe('useHydratedSearchParams (ANO-03)', () => {
  it('hydratation d’un HTML pré-rendu sans requête : aucun écart, puis paramètres appliqués', async () => {
    const container = document.createElement('div')
    // HTML du build : aucune chaîne de requête.
    container.innerHTML = renderToString(app('/fr/publications'))
    expect(container.textContent).toBe('q=')
    const onRecoverableError = vi.fn()
    let root
    await act(async () => {
      root = hydrateRoot(container, app('/fr/publications?q=santé'), { onRecoverableError })
    })
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container.textContent).toBe('q=santé')
    act(() => root.unmount())
  })

  it('rendu client hors hydratation : paramètres lus dès le premier rendu', () => {
    const container = document.createElement('div')
    const root = createRoot(container)
    act(() => root.render(app('/fr/rechercher?q=vaccin')))
    expect(container.textContent).toBe('q=vaccin')
    act(() => root.unmount())
  })
})
