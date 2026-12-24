import {
  IDLE_TIMEOUT_MS,
  authErrorReason,
  isIdle,
  missingPasswordClasses,
  normalizeRecoveryCode,
  normalizeTotpCode,
  safeQrCode,
  signInErrorReason,
  stepAfterProfile,
  stepBeforeProfile,
} from './session-logic.js'

describe('inactivité', () => {
  it('déconnecte à 30 minutes exactement', () => {
    expect(IDLE_TIMEOUT_MS).toBe(30 * 60 * 1000)
    const now = 10_000_000
    expect(isIdle(now - IDLE_TIMEOUT_MS + 1, now)).toBe(false)
    expect(isIdle(now - IDLE_TIMEOUT_MS, now)).toBe(true)
  })

  it('sans activité enregistrée, ne déconnecte pas', () => {
    expect(isIdle(NaN, Date.now())).toBe(false)
  })
})

describe('étapes de la session', () => {
  it('demande le code MFA quand un facteur existe et que la session est aal1', () => {
    expect(stepBeforeProfile({ currentLevel: 'aal1', nextLevel: 'aal2' })).toBe('mfa-challenge')
    // Même pendant un lien de réinitialisation : le code passe d'abord.
    expect(stepBeforeProfile({ currentLevel: 'aal1', nextLevel: 'aal2', passwordSetup: 'recovery' })).toBe(
      'mfa-challenge',
    )
  })

  it('demande le mot de passe après une invitation', () => {
    expect(stepBeforeProfile({ currentLevel: 'aal1', nextLevel: 'aal1', passwordSetup: 'invite' })).toBe(
      'password-setup',
    )
    expect(stepBeforeProfile({ currentLevel: 'aal2', nextLevel: 'aal2' })).toBeNull()
  })

  it('impose l’activation du MFA à l’Administrateur sans session aal2', () => {
    expect(stepAfterProfile({ role: 'admin', aal: 'aal1', mfaRequired: true })).toBe('mfa-enroll')
    expect(stepAfterProfile({ role: 'admin', aal: 'aal2', mfaRequired: true })).toBe('authenticated')
    expect(stepAfterProfile({ role: 'editor', aal: 'aal1', mfaRequired: false })).toBe('authenticated')
  })
})

describe('saisies et réponses Supabase', () => {
  it('code TOTP : 6 chiffres, espaces ignorés', () => {
    expect(normalizeTotpCode('123 456')).toBe('123456')
    expect(normalizeTotpCode('12345')).toBeNull()
    expect(normalizeTotpCode('12345a')).toBeNull()
    expect(normalizeTotpCode(undefined)).toBeNull()
    expect(normalizeRecoveryCode(' abcd efgh-jkmn pqrs ')).toBe('ABCD-EFGH-JKMN-PQRS')
    expect(normalizeRecoveryCode('ABCDEFGHJKMNPQRS')).toBe('ABCD-EFGH-JKMN-PQRS')
    expect(normalizeRecoveryCode('ABCD-EFGH-JKMN')).toBeNull()
    expect(normalizeRecoveryCode('ABCD-EFGH-JKMN-PQR!')).toBeNull()
    expect(normalizeRecoveryCode(null)).toBeNull()
  })

  it('QR code : image SVG en data URL seulement', () => {
    expect(safeQrCode('data:image/svg+xml;utf-8,<svg/>')).toBe('data:image/svg+xml;utf-8,<svg/>')
    expect(safeQrCode('javascript:alert(1)')).toBeNull()
    expect(safeQrCode('https://exemple.org/qr.svg')).toBeNull()
  })

  it('erreurs : motifs, jamais le message brut', () => {
    expect(authErrorReason({ status: 429 })).toBe('rate-limited')
    expect(authErrorReason({ code: 'weak_password' })).toBe('weak')
    expect(authErrorReason({ code: 'same_password' })).toBe('same')
    expect(authErrorReason({ message: 'Database error: relation…' })).toBe('failed')
    expect(authErrorReason(null)).toBeNull()
  })
})

describe('missingPasswordClasses', () => {
  it('signale les classes absentes, dans l’ordre', () => {
    expect(missingPasswordClasses('Un-Mot-de-Passe-Long9')).toEqual([])
    expect(missingPasswordClasses('un-mot-de-passe-long')).toEqual(['upper', 'digit'])
    expect(missingPasswordClasses('ABCDEFGHIJKL')).toEqual(['lower', 'digit', 'symbol'])
    expect(missingPasswordClasses('Abcdefghijk1~')).toEqual([])
    expect(missingPasswordClasses('Abcdefghijk1\\')).toEqual([])
    // Lettres accentuées : ni minuscule ni symbole pour Supabase.
    expect(missingPasswordClasses('ééééééééééé1A')).toEqual(['lower', 'symbol'])
    expect(missingPasswordClasses(undefined)).toEqual(['lower', 'upper', 'digit', 'symbol'])
  })
})

describe('signInErrorReason', () => {
  it('distingue identifiants refusés, limite et service injoignable', () => {
    expect(signInErrorReason({ status: 400, message: 'Invalid login credentials' })).toBe('invalid')
    expect(signInErrorReason({ status: 429 })).toBe('rate-limited')
    expect(signInErrorReason({ name: 'AuthRetryableFetchError', status: 0 })).toBe('unavailable')
    expect(signInErrorReason(null)).toBeNull()
  })
})
