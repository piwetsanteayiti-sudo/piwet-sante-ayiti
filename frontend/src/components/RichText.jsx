import { canSanitize, sanitizeRichHtml } from './rich-text-sanitize.js'

/**
 * SEUL composant autorisé à rendre du HTML (CLAUDE.md règle 5). Le texte
 * riche est déjà assaini par l'API (sanitize-html) ; DOMPurify le repasse ici
 * avant tout rendu (rich-text-sanitize.js).
 */
export function RichText({ html, className, lang }) {
  // Sans DOM (pré-rendu sous Node), rien n'est rendu : le texte riche ne
  // vient que de l'API, chargée dans le navigateur.
  if (!html || !canSanitize()) return null
  return (
    <div className={className} lang={lang} dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(html) }} />
  )
}
