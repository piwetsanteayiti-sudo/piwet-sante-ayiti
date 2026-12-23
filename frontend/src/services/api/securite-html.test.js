import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  contentSecurityPolicy,
  inlineScriptHashes,
  isNoindex,
  originOf,
  secureBuild,
  secureHtml,
} from '../../../scripts/securite-html.mjs'

const sha = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`
const PAGE =
  '<!DOCTYPE html><html lang="fr"><head><meta charSet="utf-8"/><script type="module" src="/assets/a.js"></script></head>' +
  '<body><script>window.__ctx = {"a":1}</script><script type="module" async="">import("/assets/b.js")</script><script></script></body></html>'
const ENV = { apiUrl: 'https://piwet-api.onrender.com/api/v1', supabaseUrl: 'https://abcd.supabase.co' }

describe('fin de build : CSP des pages pré-rendues (hébergement statique)', () => {
  it('empreintes des seuls scripts intégrés non vides, sans doublon', () => {
    expect(inlineScriptHashes(PAGE)).toEqual([sha('window.__ctx = {"a":1}'), sha('import("/assets/b.js")')])
    expect(inlineScriptHashes(PAGE + '<script>window.__ctx = {"a":1}</script>')).toHaveLength(2)
  })

  it('originOf : origine des adresses http(s), null sinon', () => {
    expect(originOf('https://piwet-api.onrender.com/api/v1')).toBe('https://piwet-api.onrender.com')
    expect(originOf('http://localhost:3999/api/v1')).toBe('http://localhost:3999')
    for (const bad of ['javascript:alert(1)', 'piwet.org', '', undefined]) expect(originOf(bad)).toBeNull()
  })

  it('CSP stricte : ni unsafe-inline, ni unsafe-eval, ni domaine tiers ; API et Supabase seulement', () => {
    const csp = contentSecurityPolicy(PAGE, ENV)
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*/)
    expect(csp).toContain(`script-src 'self' ${sha('window.__ctx = {"a":1}')} ${sha('import("/assets/b.js")')}`)
    expect(csp).toContain("connect-src 'self' https://piwet-api.onrender.com https://abcd.supabase.co")
    expect(csp).toContain("img-src 'self' data: https://abcd.supabase.co")
    for (const directive of ["default-src 'self'", "style-src 'self'", "font-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) {
      expect(csp).toContain(directive)
    }
  })

  it('sans variables : la CSP n’autorise que le site lui-même', () => {
    const csp = contentSecurityPolicy(PAGE, {})
    expect(csp).toContain("connect-src 'self';")
    expect(csp).toContain("img-src 'self' data:;")
  })

  it('balise ajoutée en tête de <head>, avant tout script ; page déjà traitée ou sans <head> inchangée', () => {
    const secured = secureHtml(PAGE, ENV)
    expect(secured.indexOf('http-equiv="Content-Security-Policy"')).toBeLessThan(secured.indexOf('<script'))
    // Après la déclaration d'encodage, qui reste en tête de page.
    expect(secured.indexOf('<meta charSet="utf-8"/>')).toBeLessThan(secured.indexOf('http-equiv'))
    expect(secureHtml('<html><head><title>t</title></head></html>', ENV)).toMatch(/^<html><head><meta http-equiv/)
    expect(secured).not.toContain('name="robots"')
    // Les scripts ne changent pas : leurs empreintes restent valables.
    expect(inlineScriptHashes(secured)).toEqual(inlineScriptHashes(PAGE))
    expect(secureHtml(secured, ENV)).toBe(secured)
    expect(secureHtml('<p>sans tête</p>', ENV)).toBe('<p>sans tête</p>')
  })

  it('préproduction : noindex sur chaque page', () => {
    expect(secureHtml(PAGE, { ...ENV, noindex: true })).toContain('<meta name="robots" content="noindex, nofollow"/>')
    expect(isNoindex('true')).toBe(true)
    expect(isNoindex('1')).toBe(true)
    for (const value of ['false', '0', '', undefined]) expect(isNoindex(value)).toBe(false)
  })

  it('secureBuild traite toutes les pages HTML du build, sauf les fichiers de assets/', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'piwet-csp-'))
    try {
      await mkdir(join(dir, 'fr', 'a-propos'), { recursive: true })
      await mkdir(join(dir, 'assets'), { recursive: true })
      await writeFile(join(dir, 'fr', 'a-propos', 'index.html'), PAGE)
      await writeFile(join(dir, '__spa-fallback.html'), PAGE)
      await writeFile(join(dir, 'assets', 'x.html'), PAGE)
      await writeFile(join(dir, 'fr', 'a-propos.data'), 'données')

      expect(await secureBuild(dir, ENV)).toBe(2)
      expect(await readFile(join(dir, 'fr', 'a-propos', 'index.html'), 'utf8')).toContain('Content-Security-Policy')
      expect(await readFile(join(dir, 'assets', 'x.html'), 'utf8')).toBe(PAGE)
      expect(await readFile(join(dir, 'fr', 'a-propos.data'), 'utf8')).toBe('données')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
