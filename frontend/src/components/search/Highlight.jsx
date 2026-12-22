import { highlightParts } from './search-logic.js'

/**
 * Texte avec les mots cherchés entourés de <mark>. Rendu uniquement par des
 * nœuds texte React (échappés) : aucun HTML injecté.
 */
export function Highlight({ text, q }) {
  return highlightParts(text, q).map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : part.text))
}
