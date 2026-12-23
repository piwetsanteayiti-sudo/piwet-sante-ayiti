#!/usr/bin/env node
/**
 * Recette visuelle (refonte UX/UI) — captures pleine page des pages
 * publiques à plusieurs largeurs, avec Playwright et le Chrome installé sur
 * le poste (playwright-core : aucun navigateur téléchargé).
 *
 *   node scripts/recette-visuelle.mjs --base http://localhost:5173 \
 *     --out ../docs/04-design-ux-ui/recette-visuelle/avant
 *
 * Options : --base (site à capturer, par défaut http://localhost:5173),
 * --out (dossier de sortie), --widths 1440,1024,768,390,360,
 * --pages accueil,contact (sous-ensemble des pages ci-dessous).
 * CHROME_PATH : chemin de Chrome si l'emplacement par défaut ne convient pas.
 *
 * Le script relève aussi, pour chaque page, les requêtes vers un domaine
 * autre que celui du site et de l'API locale (aucune n'est attendue) et les
 * erreurs de console ; le relevé est écrit dans <out>/releve.json.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

/** Pages publiques capturées (français ; l'accueil aussi en créole). */
export const PAGES = [
  ['accueil', '/fr'],
  ['accueil-ht', '/ht'],
  ['a-propos', '/fr/a-propos'],
  ['expertise', '/fr/expertise'],
  ['expertise-fiche', '/fr/expertise/sante-publique'],
  ['services', '/fr/services'],
  ['services-fiche', '/fr/services/conseil-et-consultation-technique'],
  ['recherche', '/fr/recherche'],
  ['publications', '/fr/publications'],
  ['actualites', '/fr/actualites'],
  ['partenariats', '/fr/partenariats'],
  ['contact', '/fr/contact'],
  ['fondateur', '/fr/fondateur'],
  ['recherche-globale', '/fr/rechercher?q=sant%C3%A9'],
  ['infolettre-confirmation', '/fr/infolettre/confirmation'],
  ['page-introuvable', '/fr/page-inexistante'],
]

const DEFAULT_WIDTHS = [1440, 1024, 768, 390, 360]

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`)
  return index !== -1 ? process.argv[index + 1] : fallback
}

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  const found = candidates.find((path) => existsSync(path))
  if (!found) throw new Error('Chrome introuvable : définir CHROME_PATH')
  return found
}

async function main() {
  const base = arg('base', 'http://localhost:5173').replace(/\/+$/, '')
  const out = resolve(arg('out', 'recette-visuelle'))
  const widths = arg('widths', DEFAULT_WIDTHS.join(',')).split(',').map(Number)
  const only = arg('pages', '')
  const pages = only ? PAGES.filter(([name]) => only.split(',').includes(name)) : PAGES
  mkdirSync(out, { recursive: true })

  const allowedHosts = new Set([new URL(base).host, 'localhost:3999', '127.0.0.1:3999'])
  const browser = await chromium.launch({ executablePath: chromePath(), headless: true })
  const releve = []
  try {
    for (const [name, path] of pages) {
      for (const width of widths) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          deviceScaleFactor: 1,
          reducedMotion: 'reduce',
          locale: 'fr-FR',
        })
        const page = await context.newPage()
        const external = new Set()
        const consoleErrors = []
        page.on('request', (request) => {
          const url = new URL(request.url())
          if (['http:', 'https:'].includes(url.protocol) && !allowedHosts.has(url.host)) external.add(url.origin)
        })
        page.on('console', (message) => {
          if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 300))
        })
        await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 60_000 })
        // Défilement jusqu'en bas puis retour en haut : les images en
        // chargement différé (loading="lazy") sont chargées avant la capture.
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 600) {
            window.scrollTo(0, y)
            await new Promise((r) => setTimeout(r, 60))
          }
          window.scrollTo(0, 0)
        })
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(400)
        const file = `${name}--${width}.png`
        await page.screenshot({ path: join(out, file), fullPage: true })
        releve.push({ page: name, path, width, file, externalOrigins: [...external], consoleErrors })
        await context.close()
        console.log(`capturé ${file}${external.size ? ` (domaines externes : ${[...external].join(', ')})` : ''}`)
      }
    }
  } finally {
    await browser.close()
  }
  writeFileSync(join(out, 'releve.json'), `${JSON.stringify({ base, date: new Date().toISOString(), widths, releve }, null, 2)}\n`)
}

await main()
