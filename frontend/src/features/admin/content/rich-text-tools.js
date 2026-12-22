/**
 * Barre d'outils du texte riche (décision PR C : pas d'éditeur WYSIWYG) :
 * transformations pures du texte d'une zone de saisie. Seules les balises
 * permises par l'API (sanitize-html) sont produites : p, strong, em, h2, h3,
 * ul, ol, li, blockquote, a (https seulement).
 */

export const HTTPS_LINK_PATTERN = /^https:\/\/[^\s"'<>/?#]+\.[^\s"'<>]+$/

const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function wrapInline(tag) {
  return (selected) => `<${tag}>${selected}</${tag}>`
}

function wrapBlock(tag) {
  return (selected) => `<${tag}>${selected.trim()}</${tag}>`
}

function wrapList(tag) {
  return (selected) => {
    const items = selected
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `  <li>${line}</li>`)
    return `<${tag}>\n${items.length ? items.join('\n') : '  <li></li>'}\n</${tag}>`
  }
}

export const RICH_TEXT_TOOLS = [
  { key: 'paragraph', apply: wrapBlock('p') },
  { key: 'bold', apply: wrapInline('strong') },
  { key: 'italic', apply: wrapInline('em') },
  { key: 'heading2', apply: wrapBlock('h2') },
  { key: 'heading3', apply: wrapBlock('h3') },
  { key: 'bulletList', apply: wrapList('ul') },
  { key: 'numberedList', apply: wrapList('ol') },
  { key: 'quote', apply: wrapBlock('blockquote') },
]

/**
 * Applique une transformation à la sélection [start, end[ de value.
 * Renvoie la nouvelle valeur et la sélection à rétablir.
 */
export function applyToSelection(value, start, end, transform) {
  const before = value.slice(0, start)
  const selected = value.slice(start, end)
  const after = value.slice(end)
  const replacement = transform(selected)
  return {
    value: `${before}${replacement}${after}`,
    selectionStart: start,
    selectionEnd: start + replacement.length,
  }
}

/** Lien : URL https seulement, texte de la sélection (ou l'URL). null si refusée. */
export function linkTransform(url) {
  const href = String(url ?? '').trim()
  if (!HTTPS_LINK_PATTERN.test(href)) return null
  return (selected) => `<a href="${href}">${selected || escapeText(href)}</a>`
}
