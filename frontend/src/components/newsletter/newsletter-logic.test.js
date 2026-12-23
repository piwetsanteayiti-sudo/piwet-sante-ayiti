import { readToken, validateSubscription } from './newsletter-logic.js'

describe('infolettre : logique (M8)', () => {
  it('exige une adresse valide et le consentement coché', () => {
    expect(validateSubscription({ email: 'marie@exemple.org', consent: true })).toEqual({})
    expect(validateSubscription({ email: '', consent: false })).toEqual({
      email: 'newsletter.errors.emailRequired',
      consent: 'newsletter.errors.consentRequired',
    })
    expect(validateSubscription({ email: 'pas-un-email', consent: true }).email).toBe('newsletter.errors.emailInvalid')
    expect(validateSubscription({ email: `${'a'.repeat(250)}@b.org`, consent: true }).email).toBe('newsletter.errors.emailInvalid')
    expect(validateSubscription({ email: 'a@b.org', consent: 'true' }).consent).toBe('newsletter.errors.consentRequired')
  })

  it('lit un jeton bien formé dans le fragment « #jeton=… », sinon null', () => {
    const token = 'A'.repeat(42) + '_'
    expect(readToken(`#jeton=${token}`)).toBe(token)
    expect(readToken(`jeton=${token}`)).toBe(token)
    for (const bad of ['', '#', '#jeton=court', `#autre=${token}`, `#jeton=${'A'.repeat(42)}%`, null]) expect(readToken(bad)).toBeNull()
  })
})
