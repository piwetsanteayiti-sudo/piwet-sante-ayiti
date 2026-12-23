/**
 * Adresse e-mail masquée pour les journaux (CLAUDE.md règle 4) :
 * « marie.dupont@exemple.org » → « m***@e***.org ». Une valeur qui n'est pas
 * une adresse donne « *** ».
 */
export function maskEmail(value: unknown): string {
  if (typeof value !== 'string') return '***';
  const at = value.lastIndexOf('@');
  if (at < 1) return '***';
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  if (dot < 1) return '***';
  return `${local[0]}***@${domain[0]}***${domain.slice(dot)}`;
}
