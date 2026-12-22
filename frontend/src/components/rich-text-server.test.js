import DOMPurify from 'dompurify'
import { JSDOM } from 'jsdom'

describe('assainissement du texte riche au pré-rendu (M9)', () => {
  afterEach(() => vi.resetModules())

  it('avec l’instance serveur (jsdom) : même liste blanche, script et liens dangereux retirés', async () => {
    const { sanitizeRichHtml, setServerPurifier, canSanitize } = await import('./rich-text-sanitize.js')
    setServerPurifier(DOMPurify(new JSDOM('').window))
    expect(canSanitize()).toBe(true)
    const html = sanitizeRichHtml(
      '<p onclick="x()">Texte <strong>gras</strong><script>alert(1)</script><img src=x onerror=alert(2)>' +
        '<a href="javascript:alert(3)">a</a><a href="https://exemple.org">b</a></p><ul><li>point</li></ul>',
    )
    expect(html).toBe(
      '<p>Texte <strong>gras</strong><a>a</a><a href="https://exemple.org" rel="noopener noreferrer" target="_blank">b</a></p><ul><li>point</li></ul>',
    )
  })

  it('sans instance utilisable : chaîne vide, jamais le HTML brut', async () => {
    const { sanitizeRichHtml, setServerPurifier, canSanitize } = await import('./rich-text-sanitize.js')
    setServerPurifier(null)
    expect(canSanitize()).toBe(false)
    expect(sanitizeRichHtml('<script>alert(1)</script>')).toBe('')
  })
})
