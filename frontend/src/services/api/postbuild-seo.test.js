import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  collectPages,
  removePlaceholders,
  robotsTxt,
  siteOrigin,
  sitemapXml,
  writeNotFoundPage,
} from '../../../scripts/postbuild-seo.mjs'
import vercel from '../../../vercel.json'

let dir
const page = async (...parts) => {
  await mkdir(join(dir, ...parts), { recursive: true })
  await writeFile(join(dir, ...parts, 'index.html'), '<!doctype html>')
}

describe('fin de build : sitemap et robots (M9)', () => {
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'piwet-build-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('siteOrigin : URL http(s) sans barre finale, sinon null', () => {
    expect(siteOrigin('https://piwet.org/')).toBe('https://piwet.org')
    expect(siteOrigin('http://localhost:5173')).toBe('http://localhost:5173')
    for (const bad of ['piwet.org', 'https://piwet.org/chemin', 'javascript:alert(1)', '', undefined]) expect(siteOrigin(bad)).toBeNull()
  })

  it('supprime les fiches de réserve et liste les pages publiques sans la recherche', async () => {
    await page('fr')
    await page('fr', 'services')
    await page('ht', 'services')
    await page('fr', 'expertise', 'sante-publique')
    await page('fr', 'rechercher')
    await page('fr', 'infolettre', 'confirmation')
    await page('fr', 'publications', '-reserve')
    await writeFile(join(dir, 'fr', 'publications', '-reserve.data'), '[]')
    await mkdir(join(dir, 'assets'), { recursive: true })

    expect(await removePlaceholders(dir)).toEqual(['/fr/publications/-reserve', '/fr/publications/-reserve.data'])
    expect(await readdir(join(dir, 'fr', 'publications'))).toEqual([])
    expect(await collectPages(dir)).toEqual(['/fr', '/fr/expertise/sante-publique', '/fr/services', '/ht/services'])
  })

  it('sitemap : chaque page avec ses équivalents dans les langues disponibles, adresses échappées', () => {
    const xml = sitemapXml(['/fr/services', '/ht/services', '/fr/expertise/a&b'], 'https://piwet.org')
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
    expect(xml.match(/<url>/g)).toHaveLength(3)
    expect(xml).toContain('<loc>https://piwet.org/ht/services</loc>')
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="fr" href="https://piwet.org/fr/services"/>')
    expect(xml).toContain('<loc>https://piwet.org/fr/expertise/a&amp;b</loc>')
    expect(xml).not.toContain('hreflang="es" href="https://piwet.org/es/services"')
  })

  it('robots : administration, recherche et liens de l’infolettre exclus, adresse du sitemap', () => {
    const txt = robotsTxt('https://piwet.org')
    expect(txt).toContain('User-agent: *\nDisallow: /admin\n')
    expect(txt).toContain('Disallow: /ht/rechercher\nDisallow: /fr/rechercher\nDisallow: /es/rechercher\nDisallow: /en/rechercher')
    expect(txt).toContain('Disallow: /ht/infolettre\nDisallow: /fr/infolettre\nDisallow: /es/infolettre\nDisallow: /en/infolettre')
    expect(txt.trim().endsWith('Sitemap: https://piwet.org/sitemap.xml')).toBe(true)
  })

  it('robots en préproduction (SITE_NOINDEX) : tout le site exclu, sans sitemap', () => {
    expect(robotsTxt('https://piwet.vercel.app', { noindex: true })).toBe('User-agent: *\nDisallow: /\n')
  })
})

describe('adresses inconnues : statut 404 (ANO-04)', () => {
  // Vercel n'applique une réécriture qu'à un chemin sans fichier ; sans
  // réécriture, il sert 404.html avec le statut 404.
  const rewritten = (path) =>
    vercel.rewrites.some(({ source, destination }) => destination === '/__spa-fallback.html' && new RegExp(`^${source}$`).test(path))

  it('404.html est la coquille de l’application, hors sitemap', async () => {
    dir = await mkdtemp(join(tmpdir(), 'piwet-build-'))
    try {
      await writeFile(join(dir, '__spa-fallback.html'), '<!doctype html><div id="coquille"></div>')
      await mkdir(join(dir, 'fr', 'contact'), { recursive: true })
      await writeFile(join(dir, 'fr', 'contact', 'index.html'), '<!doctype html>')
      await writeNotFoundPage(dir)
      expect(await readFile(join(dir, '404.html'), 'utf8')).toBe('<!doctype html><div id="coquille"></div>')
      expect(await collectPages(dir)).toEqual(['/fr/contact'])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('réécriture limitée à /admin et aux fiches publiées après le build', () => {
    for (const path of ['/admin', '/admin/messages/42', '/fr/publications/nouvelle-etude', '/ht/actualites/nouvel', '/en/expertise/x', '/es/services/y'])
      expect(rewritten(path), path).toBe(true)
    for (const path of ['/fr/inconnu', '/fr/a-propos/x/y', '/de', '/de/contact', '/xx/publications/a', '/fr/publications/a.data', '/fr/publications/a/b', '/administration', '/assets/x.js'])
      expect(rewritten(path), path).toBe(false)
  })
})
