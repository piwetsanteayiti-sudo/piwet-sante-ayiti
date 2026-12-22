import fr from './i18n/fr.json'
import ht from './i18n/ht.json'
import { createAdminI18n } from './i18n/admin-i18n.js'

function flatten(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) =>
    typeof value === 'object' ? flatten(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]],
  )
}

describe('traductions de l’administration (FR, HT)', () => {
  it('les deux langues ont exactement les mêmes clés, toutes remplies', () => {
    const frEntries = flatten(fr)
    const htEntries = flatten(ht)
    expect(htEntries.map(([k]) => k).sort()).toEqual(frEntries.map(([k]) => k).sort())
    for (const [key, value] of [...frEntries, ...htEntries]) {
      expect(typeof value, key).toBe('string')
      expect(value.trim(), key).not.toBe('')
    }
  })

  it('les variables d’interpolation sont identiques', () => {
    const vars = (text) => (text.match(/\{\{\w+\}\}/g) ?? []).sort()
    const htMap = new Map(flatten(ht))
    for (const [key, value] of flatten(fr)) expect(vars(htMap.get(key)), key).toEqual(vars(value))
  })

  it('instance séparée, repli sur le français', () => {
    const i18n = createAdminI18n('ht')
    expect(i18n.t('login.title')).toBe('Koneksyon')
    expect(i18n.t('roles.admin', { lng: 'fr' })).toBe('Administrateur')
  })
})
