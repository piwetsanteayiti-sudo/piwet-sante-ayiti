import { act, useEffect } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, useNavigate } from 'react-router'
import { useDocumentLang } from './useDocumentLang.js'

const router = {}
function Probe() {
  const navigate = useNavigate()
  useEffect(() => {
    router.navigate = navigate
  }, [navigate])
  useDocumentLang()
  return <p>page</p>
}
const app = (url) => (
  <MemoryRouter initialEntries={[url]}>
    <Probe />
  </MemoryRouter>
)

describe('useDocumentLang (ANO-06)', () => {
  afterEach(() => {
    document.documentElement.lang = ''
  })

  it('coquille pré-rendue en « ht » puis hydratée sur /en/… : le document passe en anglais', async () => {
    const container = document.createElement('div')
    // HTML de __spa-fallback.html : pré-rendu sans langue dans l'URL, donc « ht ».
    container.innerHTML = renderToString(app('/'))
    document.documentElement.lang = 'ht'
    const onRecoverableError = vi.fn()
    let root
    await act(async () => {
      root = hydrateRoot(container, app('/en/publications/fiche-publiee-apres-le-build'), { onRecoverableError })
    })
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(document.documentElement.lang).toBe('en')
    act(() => root.unmount())
  })

  it('suit les changements de langue, et revient au créole hors préfixe de langue', () => {
    const container = document.createElement('div')
    const root = createRoot(container)
    act(() => root.render(app('/es/page-inexistante')))
    expect(document.documentElement.lang).toBe('es')
    act(() => router.navigate('/fr/contact'))
    expect(document.documentElement.lang).toBe('fr')
    act(() => router.navigate('/fr/a-propos'))
    expect(document.documentElement.lang).toBe('fr')
    act(() => router.navigate('/admin'))
    expect(document.documentElement.lang).toBe('ht')
    act(() => root.unmount())
  })
})
