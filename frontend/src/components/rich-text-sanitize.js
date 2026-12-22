import DOMPurify from 'dompurify'

/**
 * Assainissement du texte riche avant rendu (CLAUDE.md règle 5) : même liste
 * blanche que l'API (sanitize-html) ; les liens gardent seulement un href
 * https et s'ouvrent dans un nouvel onglet sans accès à la page d'origine.
 */
const ALLOWED_TAGS = ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'a']
const ALLOWED_ATTR = ['href', 'rel', 'target']

/**
 * Instance DOMPurify utilisée : celle du navigateur, ou, pendant le pré-rendu
 * sous Node, une instance liée à un DOM jsdom fournie par entry.server.jsx.
 */
let purifier = typeof window !== 'undefined' ? DOMPurify : null
const hooked = new WeakSet()

/** Pré-rendu (build) : instance DOMPurify liée à un DOM serveur. */
export function setServerPurifier(instance) {
  purifier = instance
}

function installLinkHook(instance) {
  if (hooked.has(instance)) return
  instance.addHook('afterSanitizeAttributes', (node) => {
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
  hooked.add(instance)
}

/** false sans DOM utilisable : rien n'est rendu plutôt qu'un HTML non assaini. */
export const canSanitize = () => Boolean(purifier?.isSupported)

export function sanitizeRichHtml(html) {
  if (!canSanitize()) return ''
  installLinkHook(purifier)
  return purifier.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR })
}
