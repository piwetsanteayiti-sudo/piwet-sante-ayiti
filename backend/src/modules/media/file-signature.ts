import type { MediaType } from './media.config.js';

/**
 * Type réel d'un fichier d'après ses premiers octets (« signature », ou
 * nombres magiques). Le type MIME et l'extension déclarés par le navigateur
 * ne sont jamais crus seuls (CLAUDE.md règle 5, menace M14). Renvoie null
 * pour tout autre contenu, dont SVG, HTML ou exécutable.
 */
export function detectFileType(buffer: Uint8Array): MediaType | null {
  const startsWith = (bytes: number[], offset = 0) =>
    buffer.length >= offset + bytes.length && bytes.every((b, i) => buffer[offset + i] === b);

  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'; // %PDF-
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
  // RIFF....WEBP
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}

/**
 * Actions actives d'un PDF (script, lancement de programme, fichier joint) :
 * un document de santé publié par l'institution n'en a pas besoin, et un PDF
 * piégé servi au nom de l'institution est la menace M14. Recherche des noms
 * PDF dans le contenu brut : un nom encodé (#4A) est aussi détecté.
 */
// /OpenAction et /AA ne sont pas refusés seuls : de nombreux PDF ordinaires
// s'en servent pour la vue d'ouverture ; le script qu'ils déclencheraient
// est, lui, détecté par /JavaScript ou /JS.
const ACTIVE_PDF_NAMES = ['JavaScript', 'JS', 'Launch', 'EmbeddedFile', 'RichMedia', 'XFA'];

export function pdfHasActiveContent(buffer: Uint8Array): boolean {
  const text = Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength).toString('latin1');
  // Seuls les dictionnaires sont analysés : le contenu des flux (souvent
  // compressé, donc binaire) produirait des faux positifs. Limite connue :
  // un dictionnaire placé dans un flux d'objets compressé n'est pas lu.
  const dictionaries = text.replace(/stream\r?\n[\s\S]*?endstream/g, '');
  // Décode les noms PDF échappés (#xx) avant la recherche.
  const names = dictionaries.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  return ACTIVE_PDF_NAMES.some((name) => new RegExp(`/${name}(?![A-Za-z0-9])`).test(names));
}

/**
 * Nom d'origine réduit à une étiquette lisible pour l'administration : sans
 * dossier, sans caractère de contrôle ni balise, 200 caractères au plus.
 * Il n'est jamais utilisé comme chemin (le chemin est un UUID généré).
 */
export function cleanOriginalName(name: string | undefined): string | null {
  if (!name) return null;
  const base = name.split(/[\\/]/).pop() ?? '';
  // oxlint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f<>"'`]/g, '').trim().slice(0, 200);
  return clean === '' ? null : clean;
}

/** Extension en minuscules du nom d'origine (sans le point), ou ''. */
export function extensionOf(name: string | undefined): string {
  const match = /\.([A-Za-z0-9]+)$/.exec(name ?? '');
  return match ? match[1].toLowerCase() : '';
}
