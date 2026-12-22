import { resourceByKey } from '../content/resources.js'

/**
 * Médias de l'administration : règles de confort, alignées sur l'API
 * (media.config.ts) qui revalide tout (type MIME, extension, signature,
 * taille). Rôles : matrice-permissions.md, ligne « Médias ».
 */

const ALL = ['admin', 'editor', 'translator']
const EA = ['admin', 'editor']
const A = ['admin']

export const MEDIA_ROLES = { read: ALL, upload: EA, edit: EA, delete: A }

export function canMedia(action, role) {
  return Boolean(role && MEDIA_ROLES[action]?.includes(role))
}

export const MEDIA_KINDS = ['image', 'pdf']
export const MEDIA_PAGE_SIZE = 24
export const ALT_TEXT_MAX = 250

const MB = 1024 * 1024

/** Types acceptés : MIME → extensions et taille maximale (SVG refusés). */
export const MEDIA_TYPES = {
  'image/webp': { kind: 'image', extensions: ['webp'], maxBytes: 5 * MB },
  'image/jpeg': { kind: 'image', extensions: ['jpg', 'jpeg'], maxBytes: 5 * MB },
  'image/png': { kind: 'image', extensions: ['png'], maxBytes: 5 * MB },
  'application/pdf': { kind: 'pdf', extensions: ['pdf'], maxBytes: 20 * MB },
}

/** Attribut accept du champ fichier, pour une catégorie ou toutes. */
export function acceptFor(kind) {
  return Object.entries(MEDIA_TYPES)
    .filter(([, rule]) => !kind || rule.kind === kind)
    .flatMap(([mime, rule]) => [mime, ...rule.extensions.map((ext) => `.${ext}`)])
    .join(',')
}

export function mediaKind(mimeType) {
  return MEDIA_TYPES[mimeType]?.kind ?? null
}

function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(String(name ?? ''))
  return match ? match[1].toLowerCase() : ''
}

/**
 * Contrôle avant envoi : clé d'erreur (media.errors.*) ou null. Le type
 * déclaré par le navigateur et l'extension doivent concorder ; la signature
 * du fichier est vérifiée par l'API.
 */
export function checkFile(file, kind) {
  if (!file) return 'required'
  const rule = MEDIA_TYPES[file.type]
  if (!rule || !rule.extensions.includes(extensionOf(file.name))) return 'type'
  if (kind && rule.kind !== kind) return kind === 'pdf' ? 'notPdf' : 'notImage'
  if (file.size === 0) return 'empty'
  if (file.size > rule.maxBytes) return rule.kind === 'pdf' ? 'pdfTooLarge' : 'imageTooLarge'
  return null
}

/** Taille lisible (Ko, Mo), à la française. */
export function formatBytes(bytes, locale = 'fr') {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return '—'
  const format = (value, unit) =>
    `${new Intl.NumberFormat(locale === 'ht' ? 'fr-HT' : 'fr-FR', { maximumFractionDigits: 1 }).format(value)} ${unit}`
  if (n < 1024) return format(n, 'o')
  if (n < MB) return format(n / 1024, 'Ko')
  return format(n / MB, 'Mo')
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

/**
 * URL de fichier renvoyée par l'API (publique ou signée) : utilisée dans un
 * src ou un href seulement si elle est en https (http admis pour un
 * Supabase local). Sinon null (CLAUDE.md règle 5).
 */
export function safeMediaUrl(url) {
  if (typeof url !== 'string' || url.length > 2048) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:') return parsed.href
    if (parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname)) return parsed.href
  } catch {
    return null
  }
  return null
}

/** Contenu qui utilise un média → lien vers son éditeur (null si inconnu). */
const USAGE_RESOURCES = { publications: 'publications', news: 'news', expertise: 'expertise', founder: 'founder' }

export function usageLink(usage) {
  const resource = resourceByKey(USAGE_RESOURCES[usage?.resource])
  if (!resource) return null
  if (resource.mode === 'single') return `/admin/${resource.path}`
  if (typeof usage.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(usage.id)) return null
  return `/admin/${resource.path}/${usage.id}`
}

/** Paramètres de la liste lus dans l'URL : page et catégorie validées. */
export function readMediaParams(searchParams) {
  const page = Number(searchParams.get('page') ?? '1')
  const kind = searchParams.get('kind')
  return {
    page: Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1,
    kind: MEDIA_KINDS.includes(kind) ? kind : null,
  }
}
