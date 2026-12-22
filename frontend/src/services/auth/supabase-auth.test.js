import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { hasAuthLinkError, readAuthConfig, readAuthLinkType } from './supabase-auth.js'

/** Clé au format JWT (non signée) portant le rôle donné. */
function jwtWithRole(role) {
  const encode = (value) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ iss: 'supabase', role })}.signature`
}

describe('readAuthConfig (clé publique uniquement)', () => {
  const url = 'https://projet.supabase.co'

  it('accepte une clé publishable ou une ancienne clé anon', () => {
    expect(readAuthConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc' })).toEqual({
      url,
      key: 'sb_publishable_abc',
    })
    const anon = jwtWithRole('anon')
    expect(readAuthConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: anon })?.key).toBe(anon)
  })

  it('refuse une clé secrète ou service_role, et toute clé inconnue', () => {
    for (const key of ['sb_secret_abc', jwtWithRole('service_role'), jwtWithRole('authenticated'), 'cle-quelconque']) {
      expect(readAuthConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key })).toBeNull()
    }
  })

  it('exige https, sauf sur le poste local', () => {
    const key = 'sb_publishable_abc'
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'http://projet.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: key })).toBeNull()
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'javascript:alert(1)', VITE_SUPABASE_PUBLISHABLE_KEY: key })).toBeNull()
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: key })?.url).toBe(
      'http://127.0.0.1:54321',
    )
  })

  it('renvoie null si la configuration est absente', () => {
    expect(readAuthConfig({})).toBeNull()
    expect(readAuthConfig({ VITE_SUPABASE_URL: url })).toBeNull()
    expect(readAuthConfig(undefined)).toBeNull()
  })
})

describe('liens Supabase Auth dans le fragment', () => {
  it('reconnaît seulement les invitations et les réinitialisations porteuses d’un jeton', () => {
    expect(readAuthLinkType('#access_token=x&type=invite')).toBe('invite')
    expect(readAuthLinkType('#access_token=x&type=recovery')).toBe('recovery')
    expect(readAuthLinkType('#access_token=x&type=signup')).toBeNull()
    expect(readAuthLinkType('#type=invite')).toBeNull()
    expect(readAuthLinkType('')).toBeNull()
  })

  it('détecte un lien expiré ou refusé', () => {
    expect(hasAuthLinkError('#error=access_denied&error_code=otp_expired')).toBe(true)
    expect(hasAuthLinkError('#access_token=x&type=invite')).toBe(false)
    expect(hasAuthLinkError('')).toBe(false)
  })
})

describe('règle 3 : Supabase seulement pour l’authentification', () => {
  function sourceFiles(dir) {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) return sourceFiles(path)
      return /\.(js|jsx)$/.test(name) && !/\.test\.(js|jsx)$/.test(name) ? [path] : []
    })
  }

  it('seul services/auth/supabase-auth.js importe @supabase/supabase-js', () => {
    const root = join(import.meta.dirname, '..', '..')
    const importers = sourceFiles(root)
      .filter((file) => /from\s+['"]@supabase\//.test(readFileSync(file, 'utf8')))
      .map((file) => relative(root, file).replace(/\\/g, '/'))
    expect(importers).toEqual(['services/auth/supabase-auth.js'])
  })

  it('le module n’expose que client.auth', () => {
    const source = readFileSync(join(import.meta.dirname, 'supabase-auth.js'), 'utf8')
    expect(source).toMatch(/auth = client\.auth/)
    expect(source).not.toMatch(/\.from\(|\.rpc\(|\.storage\b|\.channel\(/)
  })
})
