import DOMPurify from 'dompurify'

/**
 * Assainissement du texte riche avant rendu (CLAUDE.md règle 5) : même liste
 * blanche que l'API (sanitize-html) ; les liens gardent seulement un href
 * https et s'ouvrent dans un nouvel onglet sans accès à la page d'origine.
 */
const ALLOWED_TAGS = ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'a']
const ALLOWED_ATTR = ['href', 'rel', 'target']

let hookInstalled = false
function installLinkHook() {
  if (hookInstalled) return
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName !== 'A') return
    const href = node.getAttribute('href')
    if (href && !href.startsWith('https://')) node.removeAttribute('href')
    if (node.hasAttribute('href')) {
      node.setAttribute('rel', 'noopener noreferrer')
      node.setAttribute('target', '_blank')
    } else {
      node.removeAttribute('rel')
      node.removeAttribute('target')
    }
  })
  hookInstalled = true
}

/** false sans DOM (pré-rendu sous Node) : DOMPurify ne peut pas assainir. */
export const canSanitize = () => typeof window !== 'undefined' && DOMPurify.isSupported

export function sanitizeRichHtml(html) {
  installLinkHook()
  return DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR })
}
