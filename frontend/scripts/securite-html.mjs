/**
 * Sécurité des pages pré-rendues (fin de build, appelé par postbuild-seo.mjs).
 *
 * L'hébergement est statique : aucun serveur ne peut générer un nonce par
 * requête. Chaque page reçoit donc sa propre CSP dans une balise
 * <meta http-equiv="Content-Security-Policy"> :
 *   - scripts : uniquement ceux du site et, par leur empreinte SHA-256, les
 *     scripts intégrés de CETTE page (données du pré-rendu de React Router),
 *     sans 'unsafe-inline' ;
 *   - connexions et images : le site, l'API (VITE_API_URL) et le projet
 *     Supabase (VITE_SUPABASE_URL), adresses exactes lues au build ;
 *   - aucune ressource d'un autre domaine (polices hébergées avec le site).
 * Les directives qu'une balise <meta> ne peut pas porter (frame-ancestors)
 * sont envoyées en en-tête par l'hébergeur (frontend/vercel.json).
 *
 * Préproduction : SITE_NOINDEX=true ajoute <meta name="robots"
 * content="noindex, nofollow"> à chaque page (robots.txt est écrit en
 * conséquence par postbuild-seo.mjs).
 */
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Scripts intégrés : balise <script> sans attribut src, et leur contenu exact. */
const INLINE_SCRIPT = /<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi

/** Empreintes CSP ('sha256-…') des scripts intégrés non vides de la page, sans doublon. */
export function inlineScriptHashes(html) {
  const hashes = new Set()
  for (const [, body] of html.matchAll(INLINE_SCRIPT)) {
    if (body.trim()) hashes.add(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`)
  }
  return [...hashes]
}

/** Origine (« https://hôte[:port] ») d'une adresse http(s) ; null sinon. */
export function originOf(value) {
  try {
    const url = new URL(String(value ?? '').trim())
    return ['https:', 'http:'].includes(url.protocol) ? url.origin : null
  } catch {
    return null
  }
}

/** CSP de la page : ses scripts intégrés autorisés par empreinte, API et Supabase seulement. */
export function contentSecurityPolicy(html, { apiUrl, supabaseUrl } = {}) {
  const api = originOf(apiUrl)
  const supabase = originOf(supabaseUrl)
  const sources = (...values) => [...new Set(values.filter(Boolean))].join(' ')
  return [
    "default-src 'self'",
    `script-src ${sources("'self'", ...inlineScriptHashes(html))}`,
    "style-src 'self'",
    // data: : QR code de la double authentification (administration).
    `img-src ${sources("'self'", 'data:', supabase)}`,
    "font-src 'self'",
    `connect-src ${sources("'self'", api, supabase)}`,
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

const attribute = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/**
 * Ajoute la CSP (et, si demandé, le noindex) en tête de <head>, avant tout
 * script : juste après la déclaration d'encodage si elle ouvre le <head>
 * (elle doit rester dans les premiers octets de la page), sinon juste après
 * <head>. Page sans <head> ou déjà traitée : renvoyée telle quelle.
 */
export function secureHtml(html, { apiUrl, supabaseUrl, noindex = false } = {}) {
  if (/http-equiv="Content-Security-Policy"/i.test(html)) return html
  const head = /<head\b[^>]*>/i.exec(html)
  if (!head) return html
  const tags = [`<meta http-equiv="Content-Security-Policy" content="${attribute(contentSecurityPolicy(html, { apiUrl, supabaseUrl }))}"/>`]
  if (noindex) tags.push('<meta name="robots" content="noindex, nofollow"/>')
  let at = head.index + head[0].length
  const charset = /^\s*<meta\s+charset=[^>]*>/i.exec(html.slice(at))
  if (charset) at += charset[0].length
  return html.slice(0, at) + tags.join('') + html.slice(at)
}

/** Applique secureHtml à tous les fichiers .html du build ; renvoie leur nombre. */
export async function secureBuild(clientDir, options) {
  let count = 0
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== 'assets') await walk(path)
      } else if (entry.name.endsWith('.html')) {
        const html = await readFile(path, 'utf8')
        const secured = secureHtml(html, options)
        if (secured !== html) {
          await writeFile(path, secured)
          count += 1
        }
      }
    }
  }
  await walk(clientDir)
  return count
}

/** SITE_NOINDEX : « true » ou « 1 » (préproduction). */
export function isNoindex(value) {
  return ['true', '1'].includes(String(value ?? '').trim().toLowerCase())
}
