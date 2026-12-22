import { canSanitize, sanitizeRichHtml } from './rich-text-sanitize.js'

/**
 * SEUL composant autorisé à rendre du HTML (CLAUDE.md règle 5). Le texte
 * riche est déjà assaini par l'API (sanitize-html) ; DOMPurify le repasse ici
 * avant tout rendu (rich-text-sanitize.js).
 */
export function RichText({ html, className, lang }) {
  // Sans DOMPurify utilisable, rien n'est rendu. Au pré-rendu, DOMPurify
  // dispose d'un DOM jsdom (entry.server.jsx) : même rendu qu'au navigateur.
  if (!html || !canSanitize()) return null
  return (
    <div className={className} lang={lang} dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(html) }} />
  )
}
