#!/usr/bin/env node
/**
 * Fin de build (M9, cahier § 18.4) — lancé par `npm run build` après
 * `react-router build`, sur build/client (le seul dossier à déployer) :
 *   1. supprime les fiches de réserve pré-rendues (« -reserve ») ;
 *   2. écrit sitemap.xml : les pages publiques réellement pré-rendues, avec
 *      leurs équivalents dans les autres langues (hreflang) ;
 *   3. écrit robots.txt : /admin, les résultats de recherche et les pages
 *      des liens de l'infolettre exclus,
 *      adresse du sitemap ;
 *   4. écrit 404.html (copie de la coquille __spa-fallback.html), que
 *      l'hébergement sert avec le statut 404 aux adresses inconnues (ANO-04) ;
 *   5. ajoute à chaque page sa CSP et, en préproduction (SITE_NOINDEX=true),
 *      l'interdiction d'indexation (securite-html.mjs).
 * Les adresses absolues viennent de VITE_SITE_URL (adresse publique du site,
 * en https en production) ; la CSP, de VITE_API_URL et VITE_SUPABASE_URL.
 * Les variables sont lues comme le fait Vite (fichiers .env* puis
 * environnement). Aucune donnée n'est lue ailleurs que dans le build.
 */
import { copyFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { LOCALES } from '../src/config/site.js'
import { CONTENT_SEGMENTS, PLACEHOLDER_SLUG } from './prerender-paths.mjs'
import { isNoindex, secureBuild } from './securite-html.mjs'

/** Pages pré-rendues jamais listées dans le sitemap : premier segment après la langue. */
// « recherche » : ancienne page, redirigée vers /publications (décision du 23/12/2026).
const EXCLUDED = new Set(['rechercher', 'infolettre', 'recherche'])

const xmlEscape = (value) =>
  String(value).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c])

/** Adresse publique sans barre finale ; null si ce n'est pas une URL http(s). */
export function siteOrigin(value) {
  const url = String(value ?? '').trim().replace(/\/+$/, '')
  return /^https?:\/\/[^\s/?#]+(:\d+)?$/.test(url) ? url : null
}

/**
 * Page des adresses inconnues (ANO-04) : la coquille de l'application, qui
 * affiche « page introuvable » dans la langue de l'adresse. vercel.json ne
 * réécrit plus que /admin et les fiches publiées après le build : tout autre
 * chemin sans fichier reçoit cette page avec le statut HTTP 404.
 */
export async function writeNotFoundPage(clientDir) {
  await copyFile(join(clientDir, '__spa-fallback.html'), join(clientDir, '404.html'))
}

/** Supprime les fichiers des fiches de réserve ; renvoie les chemins supprimés. */
export async function removePlaceholders(clientDir) {
  const removed = []
  for (const locale of LOCALES) {
    for (const segment of CONTENT_SEGMENTS) {
      for (const name of [PLACEHOLDER_SLUG, `${PLACEHOLDER_SLUG}.data`]) {
        const target = join(clientDir, locale, segment, name)
        try {
          await stat(target)
          await rm(target, { recursive: true, force: true })
          removed.push(`/${locale}/${segment}/${name}`)
        } catch {
          // absent : rien à faire
        }
      }
    }
  }
  return removed
}

/**
 * Pages publiques pré-rendues : chemins « /<langue>/<page> » ayant un
 * index.html, hors pages exclues et fiches de réserve.
 */
export async function collectPages(clientDir) {
  const pages = []
  async function walk(dir, parts) {
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    if (entries.some((e) => e.isFile() && e.name === 'index.html')) pages.push(parts)
    for (const e of entries) {
      if (e.isDirectory() && e.name !== 'assets' && !e.name.startsWith(PLACEHOLDER_SLUG)) await walk(join(dir, e.name), [...parts, e.name])
    }
  }
  for (const locale of LOCALES) await walk(join(clientDir, locale), [locale])
  return pages
    .filter(([, first]) => !EXCLUDED.has(first ?? ''))
    .map((parts) => `/${parts.join('/')}`)
    .sort()
}

/** sitemap.xml : une entrée par page et par langue, avec ses équivalents. */
export function sitemapXml(paths, origin) {
  const byKey = new Map()
  for (const path of paths) {
    const [, locale, ...rest] = path.split('/')
    const key = rest.join('/')
    if (!byKey.has(key)) byKey.set(key, new Map())
    byKey.get(key).set(locale, path)
  }
  const urls = []
  for (const variants of byKey.values()) {
    for (const path of variants.values()) {
      const links = LOCALES.filter((l) => variants.has(l)).map(
        (l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${xmlEscape(origin + variants.get(l))}"/>`,
      )
      urls.push(`  <url>\n    <loc>${xmlEscape(origin + path)}</loc>\n${links.join('\n')}\n  </url>`)
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
}

/**
 * robots.txt : administration et résultats de recherche exclus, adresse du
 * sitemap. Préproduction (noindex) : tout le site est exclu.
 */
export function robotsTxt(origin, { noindex = false } = {}) {
  if (noindex) return 'User-agent: *\nDisallow: /\n'
  return [
    'User-agent: *',
    'Disallow: /admin',
    ...LOCALES.map((l) => `Disallow: /${l}/rechercher`),
    ...LOCALES.map((l) => `Disallow: /${l}/infolettre`),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n')
}

async function main() {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
  const clientDir = resolve(root, 'build', 'client')
  const env = { ...loadEnv('production', root, ''), ...process.env }
  const origin = siteOrigin(env.VITE_SITE_URL) ?? 'http://localhost:5173'
  const noindex = isNoindex(env.SITE_NOINDEX)
  if (!origin.startsWith('https://')) {
    console.warn(`[seo] VITE_SITE_URL n'est pas en https (${origin}) : à définir avec l'adresse publique pour la production.`)
  }
  const removed = await removePlaceholders(clientDir)
  const pages = await collectPages(clientDir)
  await writeFile(join(clientDir, 'sitemap.xml'), sitemapXml(pages, origin))
  await writeFile(join(clientDir, 'robots.txt'), robotsTxt(origin, { noindex }))
  await writeNotFoundPage(clientDir)
  console.log(`[seo] sitemap.xml : ${pages.length} pages ; robots.txt écrit ; 404.html écrit ; ${removed.length} fichier(s) de réserve supprimé(s).`)
  if (!env.VITE_API_URL) console.warn("[securite] VITE_API_URL absente : la CSP n'autorise aucune API.")
  const secured = await secureBuild(clientDir, { apiUrl: env.VITE_API_URL, supabaseUrl: env.VITE_SUPABASE_URL, noindex })
  console.log(`[securite] CSP ajoutée à ${secured} page(s)${noindex ? ' ; indexation interdite (SITE_NOINDEX)' : ''}.`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
