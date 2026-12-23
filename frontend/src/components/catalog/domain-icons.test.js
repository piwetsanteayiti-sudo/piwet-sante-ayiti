import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DOMAIN_ICONS, isDomainIcon, parseIcon } from './domain-icons.js'

const root = join(import.meta.dirname, '..', '..', '..', '..')
const iconsDir = join(root, 'frontend', 'src', 'assets', 'icons', 'domaines')
const files = readdirSync(iconsDir).filter((f) => f.endsWith('.svg'))

/** Clés de la contrainte check de expertise_domains.icon (migration 0003). */
function migrationKeys() {
  const sql = readFileSync(join(root, 'supabase', 'migrations', '0003_expertise_services.sql'), 'utf8')
  const check = /create table public\.expertise_domains[\s\S]*?check \(icon in \(([^)]*)\)\)/.exec(sql)[1]
  return [...check.matchAll(/'([a-z-]+)'/g)].map(([, key]) => key)
}

describe('icônes des domaines : fichiers du dépôt (règle 5, étape 4)', () => {
  it.each(files)('%s : seulement svg et path, attributs sûrs, couleur héritée', (file) => {
    const svg = readFileSync(join(iconsDir, file), 'utf8')
    const elements = [...svg.matchAll(/<([a-zA-Z][\w:-]*)/g)].map(([, name]) => name)
    expect(new Set(elements)).toEqual(new Set(['svg', 'path']))
    const attributes = [...svg.matchAll(/\s([a-zA-Z][\w:-]*)="([^"]*)"/g)]
    for (const [, name, value] of attributes) {
      expect(['xmlns', 'viewBox', 'fill', 'fill-rule', 'clip-rule', 'd']).toContain(name)
      if (name === 'fill') expect(['none', 'currentColor']).toContain(value)
      if (name === 'xmlns') expect(value).toBe('http://www.w3.org/2000/svg')
    }
    expect(svg).not.toMatch(/script|foreignObject|href|url\(|\son\w+=/i)
  })

  it('une icône par clé de la base (migration 0003), plus l’icône par défaut', () => {
    const keys = migrationKeys()
    expect(keys).toHaveLength(9)
    expect(files.map((f) => f.replace(/\.svg$/, '')).sort()).toEqual([...keys, 'default'].sort())
    for (const key of keys) {
      expect(isDomainIcon(key)).toBe(true)
      expect(DOMAIN_ICONS[key].paths.length).toBeGreaterThan(0)
    }
    expect(isDomainIcon('default')).toBe(false)
    expect(isDomainIcon('constructor')).toBe(false)
  })
})

describe('parseIcon : seuls les tracés sont repris', () => {
  it('ignore tout élément autre que path et tout tracé suspect', () => {
    const { viewBox, paths } = parseIcon(
      '<svg viewBox="0 0 48 48"><script>alert(1)</script><path d="M0 0h4v4z" fill-rule="evenodd" onclick="x()"/>' +
        '<path d="javascript:alert(1)"/><foreignObject><div/></foreignObject><image href="https://tiers.example/x.png"/></svg>',
    )
    expect(viewBox).toBe('0 0 48 48')
    expect(paths).toEqual([{ d: 'M0 0h4v4z', fillRule: 'evenodd' }])
  })
})
