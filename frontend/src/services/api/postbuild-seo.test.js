import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collectPages, removePlaceholders, robotsTxt, siteOrigin, sitemapXml } from '../../../scripts/postbuild-seo.mjs'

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
