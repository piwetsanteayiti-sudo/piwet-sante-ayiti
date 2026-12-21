import sanitizeHtml from 'sanitize-html';

/**
 * Texte riche assaini à l'enregistrement (CLAUDE.md règle 5) : liste blanche
 * de balises de mise en forme, liens https uniquement, aucun attribut de
 * style ni d'événement, aucun script, iframe ou image.
 * Le frontend repasse le HTML dans DOMPurify avant affichage.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'a'],
  // rel et target sont ajoutés par transformTags : ils doivent être permis.
  allowedAttributes: { a: ['href', 'rel', 'target'] },
  allowedSchemes: ['https'],
  allowedSchemesAppliedToAttributes: ['href'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }),
  },
};

export function sanitizeRichText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const clean = sanitizeHtml(value, OPTIONS).trim();
  return clean === '' ? null : clean;
}
