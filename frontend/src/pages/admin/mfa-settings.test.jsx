import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MfaSettings } from '../../features/admin/MfaSettings.jsx'
import { createAdminI18n } from '../../features/admin/i18n/admin-i18n.js'
import { adminClient } from '../../services/api/admin.js'
import { renderAt } from '../../test/render.jsx'

const CODES = Array.from({ length: 10 }, (_, i) => `ABCD-EFGH-JKMN-PQ${String.fromCharCode(65 + i)}${i}`)

function renderSettings({ aal = 'aal2', lng = 'fr' } = {}) {
  const i18n = createAdminI18n(lng)
  return renderAt('/admin/compte', null, {
    routes: [
      {
        path: '/admin/compte',
        element: (
          <I18nextProvider i18n={i18n}>
            <MfaSettings profile={{ role: 'admin', aal }} />
          </I18nextProvider>
        ),
      },
    ],
  })
}

/** Adaptateur axios : état puis génération ; journalise les appels. */
function mockApi({ remaining = 3, totp = true, failGenerate = false } = {}) {
  const calls = []
  let left = remaining
  adminClient.defaults.adapter = async (config) => {
    calls.push(`${config.method} ${config.url}`)
    if (config.method === 'get') {
      return {
        status: 200,
        headers: {},
        config,
        data: {
          totp: { enabled: totp, enrolledAt: totp ? '2026-12-20T15:00:00Z' : null },
          recoveryCodes: { remaining: left, generatedAt: left ? '2026-12-21T15:00:00Z' : null },
        },
      }
    }
    if (failGenerate) {
      const error = new Error('HTTP 403')
      error.response = { status: 403, data: {}, headers: {}, config }
      throw error
    }
    left = 10
    return { status: 201, headers: {}, config, data: { codes: CODES, generatedAt: '2026-12-23T15:00:00Z' } }
  }
  return calls
}

afterEach(() => {
  delete adminClient.defaults.adapter
})

describe('Double authentification (Mon compte)', () => {
  it('affiche la clé active et le nombre de codes restants', async () => {
    mockApi({ remaining: 3 })
    renderSettings()
    expect(await screen.findByText('Codes de secours disponibles : 3 sur 10.', { exact: false })).toBeTruthy()
    expect(screen.getByText(/^Activée le /)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Régénérer la clé' }).disabled).toBe(false)
  })

  it('régénère les codes après confirmation et les affiche une seule fois', async () => {
    const calls = mockApi({ remaining: 3 })
    const user = userEvent.setup()
    renderSettings()
    await user.click(await screen.findByRole('button', { name: 'Générer de nouveaux codes' }))
    expect(screen.getByText('Les codes actuels (3) ne fonctionneront plus. Continuer ?')).toBeTruthy()
    expect(calls.filter((c) => c.startsWith('post'))).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Générer' }))
    expect(await screen.findByText(CODES[0])).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    expect(screen.getByText('Notez ces codes maintenant : ils ne seront plus jamais affichés.')).toBeTruthy()
    expect(calls).toContain('post /admin/me/mfa/recovery-codes')
    await user.click(screen.getByRole('button', { name: 'J’ai mis mes codes en lieu sûr' }))
    expect(screen.queryByText(CODES[0])).toBeNull()
    expect(await screen.findByText('Codes de secours disponibles : 10 sur 10.', { exact: false })).toBeTruthy()
  })

  it('sans code restant : génération directe, sans confirmation', async () => {
    const calls = mockApi({ remaining: 0 })
    const user = userEvent.setup()
    renderSettings({ lng: 'ht' })
    expect(await screen.findByText('Pa gen okenn kòd sekou disponib.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Jenere nouvo kòd' }))
    expect(await screen.findByText(CODES[9])).toBeTruthy()
    expect(calls).toContain('post /admin/me/mfa/recovery-codes')
  })

  it('refus de l’API : message d’erreur, aucun code affiché', async () => {
    mockApi({ remaining: 0, failGenerate: true })
    const user = userEvent.setup()
    renderSettings()
    await user.click(await screen.findByRole('button', { name: 'Générer de nouveaux codes' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText(CODES[0])).toBeNull()
  })

  it('session aal1 : actions désactivées', async () => {
    mockApi({ remaining: 3 })
    renderSettings({ aal: 'aal1' })
    expect((await screen.findByRole('button', { name: 'Générer de nouveaux codes' })).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Régénérer la clé' }).disabled).toBe(true)
  })

  it('clé non activée : propose l’activation, pas de codes', async () => {
    mockApi({ totp: false, remaining: 0 })
    renderSettings({ aal: 'aal1' })
    expect(await screen.findByRole('button', { name: /Activer/ })).toBeTruthy()
    expect(screen.queryByText('Codes de secours')).toBeNull()
  })
})
