/**
 * Attribut lang d'un texte venant de l'API : renseigné seulement si le texte
 * n'est pas dans la langue de la page (repli sur le français), pour les
 * lecteurs d'écran (WCAG 3.1.2). Même règle que le composant <T>.
 */
export function contentLang(content, pageLocale) {
  return content?.locale && content.locale !== pageLocale ? content.locale : undefined
}

/** Initiales d'un nom, pour le visuel neutre qui remplace le portrait. */
export function initials(fullName) {
  return fullName
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}
