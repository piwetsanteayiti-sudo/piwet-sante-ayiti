import { ADMIN_MENU, menuForRole } from './admin-menu.js'

const keys = (items) => items.map((item) => item.key)
const ADMIN_ONLY = ['messages', 'newsletter', 'users', 'audit', 'settings']

describe('menu par rôle (matrice-permissions.md)', () => {
  it('l’Administrateur voit toutes les entrées', () => {
    expect(keys(menuForRole('admin', { includePending: true }))).toEqual(keys(ADMIN_MENU))
  })

  it.each(['editor', 'translator'])('%s ne voit ni messages, ni utilisateurs, ni journal, ni paramètres', (role) => {
    const visible = keys(menuForRole(role, { includePending: true }))
    for (const key of ADMIN_ONLY) expect(visible).not.toContain(key)
    expect(visible).toContain('dashboard')
  })

  it('un rôle inconnu ne voit rien', () => {
    expect(menuForRole('visitor', { includePending: true })).toEqual([])
    expect(menuForRole(undefined)).toEqual([])
  })

  it('n’affiche que les écrans livrés', () => {
    expect(keys(menuForRole('admin'))).toEqual([
      'dashboard',
      'pages',
      'institution',
      'navigation',
      'expertise',
      'publications',
      'news',
      'partnerships',
      'media',
      'translations',
      'messages',
      'newsletter',
      'users',
      'audit',
      'settings',
      'account',
    ])
  })
})
