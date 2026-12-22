import {
  auditApiParams,
  dayToIso,
  gapLink,
  inviteErrors,
  invitePayload,
  metadataEntries,
  readAuditParams,
  readGapParams,
  readMessageParams,
  readUserParams,
  safeMailto,
  settingsErrors,
  settingsForm,
  settingsPayload,
  socialErrors,
  socialForm,
  socialPayload,
  toSearch,
  userPayload,
} from './manage-logic.js'

const ID = '11111111-1111-4111-8111-111111111111'
const sp = (text) => new URLSearchParams(text)

describe('liens sûrs', () => {
  it('mailto seulement pour une adresse strictement valide', () => {
    expect(safeMailto('marie@exemple.org')).toBe('mailto:marie@exemple.org')
    expect(safeMailto('marie@exemple.org?subject=x')).toBeNull()
    expect(safeMailto('marie@exemple.org\nbcc:autre@x.org')).toBeNull()
    expect(safeMailto('"x"@exemple.org')).toBeNull()
    expect(safeMailto('javascript:alert(1)//@x.org')).toBeNull()
    expect(safeMailto(null)).toBeNull()
  })

  it('traduction manquante → éditeur du contenu', () => {
    expect(gapLink({ resource: 'about_values', id: ID })).toBe(`/admin/a-propos/valeurs/${ID}`)
    expect(gapLink({ resource: 'partnership_axes', id: ID })).toBe(`/admin/partenariats/axes/${ID}`)
    expect(gapLink({ resource: 'founder', id: 'f' })).toBe('/admin/a-propos/fondateur')
    expect(gapLink({ resource: 'news', id: '../x' })).toBeNull()
    expect(gapLink({ resource: 'inconnu', id: ID })).toBeNull()
  })
})

describe('paramètres d’URL (mêmes règles que les DTO)', () => {
  it('messages, utilisateurs, traductions', () => {
    expect(readMessageParams(sp('status=handled&page=2'))).toEqual({ page: 2, status: 'handled' })
    expect(readMessageParams(sp('status=deleted&page=0'))).toEqual({ page: 1, status: '' })
    expect(readUserParams(sp(`q=${'a'.repeat(150)}`)).q).toHaveLength(100)
    expect(readGapParams(sp('resource=about_values')).resource).toBe('about_values')
    expect(readGapParams(sp('resource=values')).resource).toBe('')
  })

  it('journal : valeurs invalides ignorées', () => {
    expect(readAuditParams(sp(`action=publications.publish&resource=publications&actorId=${ID}&from=2026-12-01&to=2026-12-20`))).toEqual({
      page: 1,
      action: 'publications.publish',
      resource: 'publications',
      actorId: ID,
      from: '2026-12-01',
      to: '2026-12-20',
    })
    expect(readAuditParams(sp("action=x' or 1=1&resource=A-B&actorId=42&from=01/12/2026"))).toEqual({
      page: 1,
      action: '',
      resource: '',
      actorId: '',
      from: '',
      to: '',
    })
  })

  it('journal : jours convertis en bornes ISO avec fuseau', () => {
    const params = auditApiParams({ page: 1, action: '', resource: 'news', actorId: '', from: '2026-12-01', to: '2026-12-02' })
    expect(params.resource).toBe('news')
    expect(params.from).toMatch(/Z$/)
    expect(Date.parse(params.to) - Date.parse(params.from)).toBe(2 * 24 * 3600 * 1000 - 1)
    expect(params).not.toHaveProperty('action')
    expect(dayToIso('2026-13-45')).toBeUndefined()
  })

  it('URL sans valeurs vides ni page 1', () => {
    expect(toSearch({ page: 1, status: '', q: 'x' }).toString()).toBe('q=x')
    expect(toSearch({ page: 3 }).toString()).toBe('page=3')
  })

  it('détails du journal en texte, bornés', () => {
    expect(metadataEntries({ fields: ['slug', 'title'], from: 'draft' })).toEqual([
      ['fields', '["slug","title"]'],
      ['from', 'draft'],
    ])
    expect(metadataEntries(null)).toEqual([])
    expect(metadataEntries([1, 2])).toEqual([])
    expect(metadataEntries({ long: 'x'.repeat(500) })[0][1]).toHaveLength(300)
  })
})

describe('utilisateurs', () => {
  it('invitation : e-mail et rôle requis, nom facultatif', () => {
    expect(inviteErrors({ email: 'pas-un-email', role: 'owner', displayName: '' })).toEqual({ email: 'email', role: 'required' })
    expect(inviteErrors({ email: 'a@exemple.org', role: 'editor', displayName: '' })).toEqual({})
    expect(invitePayload({ email: ' A@Exemple.org ', role: 'editor', displayName: ' ' })).toEqual({ email: 'a@exemple.org', role: 'editor' })
  })

  it('modification : champs changés seulement ; jamais son propre rôle ni son activation', () => {
    const user = { role: 'editor', isActive: true, displayName: 'Marie', isSelf: false }
    expect(userPayload({ role: 'admin', isActive: false, displayName: 'Marie' }, user)).toEqual({ role: 'admin', isActive: false })
    expect(userPayload({ role: 'editor', isActive: true, displayName: '' }, user)).toEqual({ displayName: null })
    const self = { ...user, isSelf: true }
    expect(userPayload({ role: 'translator', isActive: false, displayName: 'Marie' }, self)).toEqual({})
  })
})

describe('paramètres', () => {
  const settings = { siteName: 'PIWÈT', defaultLocale: 'ht', email: 'info@exemple.org', phones: ['+509 33 84 6346'] }

  it('contrôle et corps (champs changés seulement)', () => {
    const form = settingsForm(settings)
    expect(settingsPayload(form, settings)).toEqual({})
    const changed = { ...form, phones: '+509 33 84 6346\n+1 (912) 915 1830', email: 'Contact@Exemple.org' }
    expect(settingsErrors(changed)).toEqual({})
    expect(settingsPayload(changed, settings)).toEqual({ email: 'contact@exemple.org', phones: ['+509 33 84 6346', '+1 (912) 915 1830'] })
    expect(settingsErrors({ ...form, siteName: ' ', email: 'x', phones: 'abc' })).toEqual({ siteName: 'required', email: 'email', phones: 'phone' })
    expect(settingsErrors({ ...form, phones: Array(6).fill('+509 1234 5678').join('\n') }).phones).toBe('tooManyItems')
  })

  it('réseaux : https seulement, ordre 0 à 100, URL vidée → null', () => {
    const link = { network: 'x', url: 'https://x.com/piwet', sortOrder: 2, visible: true }
    expect(socialErrors({ url: 'http://x.com/piwet', sortOrder: '2', visible: true })).toEqual({ url: 'https' })
    expect(socialErrors({ url: 'javascript:alert(1)', sortOrder: '101', visible: true })).toEqual({ url: 'https', sortOrder: 'range' })
    expect(socialPayload({ ...socialForm(link), url: '' }, link)).toEqual({ url: null })
    expect(socialPayload({ ...socialForm(link), visible: false, sortOrder: '5' }, link)).toEqual({ sortOrder: 5, visible: false })
  })
})
