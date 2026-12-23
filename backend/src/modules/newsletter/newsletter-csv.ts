/**
 * Export CSV des abonnés (M8) protégé contre l'injection de formule
 * (threat-model M25) : une cellule qui commence par =, +, -, @, tabulation
 * ou retour chariot est préfixée d'une apostrophe, puis toute cellule est
 * entourée de guillemets (guillemets doublés). Fin de ligne CRLF, BOM UTF-8
 * pour l'ouverture correcte des accents dans un tableur.
 */
export type CsvValue = string | number | null | undefined;

export function csvCell(value: CsvValue): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: CsvValue[][]): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
