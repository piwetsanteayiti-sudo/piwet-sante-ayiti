import { RICH_TEXT_TOOLS, applyToSelection, linkTransform } from './rich-text-tools.js'

const tool = (key) => RICH_TEXT_TOOLS.find((t) => t.key === key).apply

describe('barre d’outils du texte riche', () => {
  it('entoure la sélection', () => {
    const result = applyToSelection('Bonjour Haïti', 8, 13, tool('bold'))
    expect(result.value).toBe('Bonjour <strong>Haïti</strong>')
    expect(result.value.slice(result.selectionStart, result.selectionEnd)).toBe('<strong>Haïti</strong>')
  })

  it('liste : une ligne par élément', () => {
    expect(applyToSelection('un\ndeux', 0, 7, tool('bulletList')).value).toBe('<ul>\n  <li>un</li>\n  <li>deux</li>\n</ul>')
  })

  it('ne produit que des balises permises par l’API', () => {
    const allowed = ['p', 'strong', 'em', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'a']
    for (const { apply } of RICH_TEXT_TOOLS) {
      const tags = apply('x').match(/<\/?([a-z0-9]+)/g).map((t) => t.replace(/[</]/g, ''))
      for (const tag of tags) expect(allowed).toContain(tag)
    }
  })

  it('lien : https seulement, sans guillemets ni chevrons', () => {
    expect(linkTransform('https://exemple.org/page')('texte')).toBe('<a href="https://exemple.org/page">texte</a>')
    expect(linkTransform('https://exemple.org')('')).toBe('<a href="https://exemple.org">https://exemple.org</a>')
    for (const url of ['javascript:alert(1)', 'http://exemple.org', 'https://exemple.org/" onclick="x', 'https://a.b/<script>', '//exemple.org']) {
      expect(linkTransform(url), url).toBeNull()
    }
  })
})
