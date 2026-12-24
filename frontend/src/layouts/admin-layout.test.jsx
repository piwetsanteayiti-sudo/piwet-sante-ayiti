import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { adminClient } from '../services/api/admin.js'
import { renderAt } from '../test/render.jsx'
import AdminLayout from './AdminLayout.jsx'
import AdminAccountPage from '../pages/admin/AdminAccountPage.jsx'

// Faux client Supabase Auth : aucun appel réseau. Chaque test règle son état.
const fake = vi.hoisted(() => ({ auth: null }))
vi.mock('../services/auth/supabase-auth.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getSupabaseAuth: () => fake.auth,
}))

const GOOD_PASSWORD = 'mot-de-passe-correct'
const GOOD_CODE = '123456'

function createFakeAuth({ session = null, factors = [], aal = 'aal1' } = {}) {
  const state = {
    session,
    factors,
    levels: { currentLevel: session ? aal : null, nextLevel: factors.length ? 'aal2' : aal },
  }
  const auth = {
    state,
    getSession: vi.fn(async () => ({ data: { session: state.session } })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    signInWithPassword: vi.fn(async ({ password }) => {
      if (password !== GOOD_PASSWORD) return { error: { status: 400, message: 'Invalid login credentials' } }
      state.session = { access_token: 'jeton-test' }
      state.levels = { currentLevel: 'aal1', nextLevel: state.factors.length ? 'aal2' : 'aal1' }
      return { error: null }
    }),
    signOut: vi.fn(async () => {
      state.session = null
      return { error: null }
    }),
    resetPasswordForEmail: vi.fn(async () => ({ error: null })),
    updateUser: vi.fn(async () => ({ error: null })),
    mfa: {
      getAuthenticatorAssuranceLevel: vi.fn(async () => ({ data: state.levels })),
      listFactors: vi.fn(async () => ({ data: { totp: state.factors, all: state.factors } })),
      challengeAndVerify: vi.fn(async ({ code }) => {
        if (code !== GOOD_CODE) return { error: { status: 422, code: 'mfa_verification_failed' } }
        state.levels = { currentLevel: 'aal2', nextLevel: 'aal2' }
        return { error: null }
      }),
      enroll: vi.fn(async () => ({
        data: { id: 'facteur-1', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'SECRETBASE32' } },
        error: null,
      })),
      unenroll: vi.fn(async () => ({ error: null })),
    },
  }
  return auth
}

/** API simulée : /admin/me selon le rôle, et le niveau aal du faux client. */
function mockApi({ role = 'editor', meStatus = 200 } = {}) {
  const calls = []
  adminClient.defaults.adapter = async (config) => {
    calls.push({ url: config.url, authorization: config.headers.get('Authorization') })
    if (config.url === '/admin/me') {
      if (meStatus !== 200) {
        const error = new Error('HTTP')
        error.response = { status: meStatus, data: {}, headers: {}, config }
        throw error
      }
      const aal = fake.auth.state.levels.currentLevel
      return {
        status: 200,
        data: { id: 'p1', role, displayName: 'Marie Test', aal, mfaRequired: role === 'admin' },
        headers: {},
        config,
      }
    }
    if (config.url === '/admin/me/mfa') {
      const enabled = fake.auth.state.levels.currentLevel === 'aal2'
      return {
        status: 200,
        data: {
          totp: { enabled, enrolledAt: enabled ? '2026-12-20T15:00:00Z' : null },
          recoveryCodes: { remaining: 0, generatedAt: null },
        },
        headers: {},
        config,
      }
    }
    return { status: 200, data: {}, headers: {}, config }
  }
  return calls
}

function renderAdmin(url = '/admin') {
  const routes = [
    {
      path: '/admin',
      element: <AdminLayout />,
      children: [
        { index: true, element: <h1>Tableau secret</h1> },
        { path: 'compte', element: <AdminAccountPage /> },
      ],
    },
  ]
  return renderAt(url, null, { routes })
}

beforeEach(() => {
  window.sessionStorage.clear()
  window.localStorage.clear()
})

afterEach(() => {
  delete adminClient.defaults.adapter
  fake.auth = null
})

async function signIn(user, password = GOOD_PASSWORD) {
  await user.type(await screen.findByLabelText('Adresse e-mail'), 'marie@exemple.org')
  await user.type(screen.getByLabelText('Mot de passe'), password)
  await user.click(screen.getByRole('button', { name: 'Se connecter' }))
}

describe('AdminLayout : connexion', () => {
  it('sans session : formulaire de connexion, aucun contenu admin', async () => {
    fake.auth = createFakeAuth()
    mockApi()
    renderAdmin()
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeTruthy()
    expect(screen.queryByText('Tableau secret')).toBeNull()
  })

  it('identifiants refusés : message générique, jamais le message de Supabase', async () => {
    fake.auth = createFakeAuth()
    mockApi()
    const user = userEvent.setup()
    renderAdmin()
    await signIn(user, 'mauvais-mot-de-passe')
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Adresse e-mail ou mot de passe incorrect.')
    expect(screen.queryByText(/Invalid login credentials/)).toBeNull()
    expect(screen.queryByText('Tableau secret')).toBeNull()
  })

  it('Éditeur : connecté, jeton envoyé à l’API, menu par rôle', async () => {
    fake.auth = createFakeAuth()
    const calls = mockApi({ role: 'editor' })
    const user = userEvent.setup()
    renderAdmin()
    await signIn(user)
    expect(await screen.findByRole('heading', { name: 'Tableau secret' })).toBeTruthy()
    expect(calls.find((c) => c.url === '/admin/me').authorization).toBe('Bearer jeton-test')
    const nav = screen.getByRole('navigation', { name: 'Menu d’administration' })
    expect(nav.textContent).toContain('Tableau de bord')
    expect(nav.textContent).not.toContain('Utilisateurs')
    expect(screen.getByText('Marie Test · Éditeur')).toBeTruthy()
  })

  it('Administrateur sans facteur : activation du MFA imposée avant tout contenu', async () => {
    fake.auth = createFakeAuth()
    mockApi({ role: 'admin' })
    const user = userEvent.setup()
    renderAdmin()
    await signIn(user)
    expect(await screen.findByRole('heading', { name: 'Activer la double authentification' })).toBeTruthy()
    expect(screen.getByText('La double authentification est obligatoire pour le rôle Administrateur.')).toBeTruthy()
    expect(screen.queryByText('Tableau secret')).toBeNull()
    const qr = await screen.findByRole('img', { name: 'Code QR de la double authentification' })
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml/)
    await user.type(screen.getByLabelText('Code à 6 chiffres'), GOOD_CODE)
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(await screen.findByRole('heading', { name: 'Tableau secret' })).toBeTruthy()
    expect(fake.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'facteur-1', code: GOOD_CODE })
  })

  it('facteur vérifié : code demandé ; code faux refusé, code juste accepté', async () => {
    fake.auth = createFakeAuth({ factors: [{ id: 'f-ok', status: 'verified', factor_type: 'totp' }] })
    mockApi({ role: 'admin' })
    const user = userEvent.setup()
    renderAdmin()
    await signIn(user)
    expect(await screen.findByRole('heading', { name: 'Double authentification' })).toBeTruthy()
    await user.type(screen.getByLabelText('Code à 6 chiffres'), '000000')
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(await screen.findByText('Code incorrect ou expiré.')).toBeTruthy()
    expect(screen.queryByText('Tableau secret')).toBeNull()
    await user.clear(screen.getByLabelText('Code à 6 chiffres'))
    await user.type(screen.getByLabelText('Code à 6 chiffres'), GOOD_CODE)
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(await screen.findByRole('heading', { name: 'Tableau secret' })).toBeTruthy()
  })

  it('compte refusé par l’API (401) : déconnexion et message', async () => {
    fake.auth = createFakeAuth()
    mockApi({ meStatus: 401 })
    const user = userEvent.setup()
    renderAdmin()
    await signIn(user)
    expect(
      await screen.findByText('Ce compte n’a pas accès à l’administration ou il est désactivé.'),
    ).toBeTruthy()
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(screen.queryByText('Tableau secret')).toBeNull()
  })

  it('API injoignable : écran d’erreur avec relance, sans contenu', async () => {
    fake.auth = createFakeAuth({ session: { access_token: 'jeton-test' } })
    mockApi({ meStatus: 503 })
    renderAdmin()
    expect(await screen.findByRole('heading', { name: 'Impossible de vérifier la session' })).toBeTruthy()
    expect(screen.queryByText('Tableau secret')).toBeNull()
  })
})

describe('AdminLayout : fin de session', () => {
  it('bouton de déconnexion', async () => {
    fake.auth = createFakeAuth({ session: { access_token: 'jeton-test' } })
    mockApi({ role: 'translator' })
    const user = userEvent.setup()
    renderAdmin()
    await user.click(await screen.findByRole('button', { name: 'Se déconnecter' }))
    expect(await screen.findByText('Vous êtes déconnecté.')).toBeTruthy()
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(window.sessionStorage.getItem('piwet.admin.lastActivity')).toBeNull()
  })

  it('session reprise après plus de 30 minutes sans activité : déconnexion', async () => {
    window.sessionStorage.setItem('piwet.admin.lastActivity', String(Date.now() - 31 * 60 * 1000))
    fake.auth = createFakeAuth({ session: { access_token: 'jeton-test' } })
    const calls = mockApi()
    renderAdmin()
    expect(await screen.findByText('Vous avez été déconnecté après 30 minutes d’inactivité.')).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('30 minutes sans activité pendant la session : déconnexion', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      fake.auth = createFakeAuth({ session: { access_token: 'jeton-test' } })
      mockApi()
      renderAdmin()
      expect(await screen.findByRole('heading', { name: 'Tableau secret' })).toBeTruthy()
      await act(async () => {
        vi.advanceTimersByTime(29 * 60 * 1000)
      })
      expect(screen.getByRole('heading', { name: 'Tableau secret' })).toBeTruthy()
      // Une activité repousse l'échéance.
      fireEvent.keyDown(window, { key: 'a' })
      await act(async () => {
        vi.advanceTimersByTime(29 * 60 * 1000)
      })
      expect(screen.getByRole('heading', { name: 'Tableau secret' })).toBeTruthy()
      await act(async () => {
        vi.advanceTimersByTime(2 * 60 * 1000)
      })
      await waitFor(() =>
        expect(screen.getByText('Vous avez été déconnecté après 30 minutes d’inactivité.')).toBeTruthy(),
      )
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('AdminLayout : liens reçus par e-mail', () => {
  it('invitation : choix du mot de passe (12 caractères, classes exigées, confirmation)', async () => {
    window.history.replaceState(null, '', '/admin#access_token=x&type=invite')
    fake.auth = createFakeAuth({ session: { access_token: 'jeton-test' } })
    mockApi()
    const user = userEvent.setup()
    renderAdmin()
    expect(await screen.findByRole('heading', { name: 'Bienvenue : choisissez votre mot de passe' })).toBeTruthy()
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'court')
    await user.type(screen.getByLabelText('Confirmer le mot de passe'), 'court')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Le mot de passe doit contenir au moins 12 caractères.')).toBeTruthy()
    expect(fake.auth.updateUser).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Nouveau mot de passe'))
    await user.clear(screen.getByLabelText('Confirmer le mot de passe'))
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'un-mot-de-passe-long')
    await user.type(screen.getByLabelText('Confirmer le mot de passe'), 'un-mot-de-passe-long')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Il manque au mot de passe : une majuscule, un chiffre.')).toBeTruthy()
    expect(fake.auth.updateUser).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Nouveau mot de passe'))
    await user.clear(screen.getByLabelText('Confirmer le mot de passe'))
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'Un-Mot-de-Passe-Long9')
    await user.type(screen.getByLabelText('Confirmer le mot de passe'), 'Un-Mot-de-Passe-Long9')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByRole('heading', { name: 'Tableau secret' })).toBeTruthy()
    expect(fake.auth.updateUser).toHaveBeenCalledWith({ password: 'Un-Mot-de-Passe-Long9' })
    expect(window.sessionStorage.getItem('piwet.admin.passwordSetup')).toBeNull()
    window.history.replaceState(null, '', '/')
  })

  it('lien expiré : retiré de l’URL et signalé', async () => {
    window.history.replaceState(null, '', '/admin#error=access_denied&error_code=otp_expired')
    fake.auth = createFakeAuth()
    mockApi()
    renderAdmin()
    expect(await screen.findByText(/Ce lien n’est plus valide/)).toBeTruthy()
    expect(window.location.hash).toBe('')
    window.history.replaceState(null, '', '/')
  })

  it('mot de passe oublié : même réponse que le compte existe ou non', async () => {
    fake.auth = createFakeAuth()
    mockApi()
    const user = userEvent.setup()
    renderAdmin()
    await user.click(await screen.findByRole('button', { name: 'Mot de passe oublié ?' }))
    await user.type(screen.getByLabelText('Adresse e-mail'), 'inconnu@exemple.org')
    await user.click(screen.getByRole('button', { name: 'Envoyer le lien' }))
    expect(await screen.findByText('Si un compte existe pour cette adresse, un e-mail vient d’être envoyé.')).toBeTruthy()
    expect(fake.auth.resetPasswordForEmail).toHaveBeenCalledWith('inconnu@exemple.org', {
      redirectTo: `${window.location.origin}/admin`,
    })
  })
})

describe('AdminLayout : langue et compte', () => {
  it('menu mobile : bouton avec la page courante, replié après navigation', async () => {
    fake.auth = createFakeAuth({ session: { access_token: 'jeton-test' } })
    mockApi({ role: 'editor' })
    const user = userEvent.setup()
    renderAdmin('/admin')
    const toggle = await screen.findByRole('button', { name: /Menu/ })
    expect(toggle.textContent).toBe('MenuTableau de bord')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById(toggle.getAttribute('aria-controls')).tagName).toBe('UL')
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    await user.click(screen.getByRole('link', { name: 'Mon compte' }))
    expect(await screen.findByRole('heading', { name: 'Mon compte' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Menu/ }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByRole('button', { name: /Menu/ }).textContent).toBe('MenuMon compte')
  })

  it('bascule l’interface en créole et mémorise le choix', async () => {
    fake.auth = createFakeAuth()
    mockApi()
    const user = userEvent.setup()
    renderAdmin()
    await screen.findByRole('heading', { name: 'Connexion' })
    await user.click(screen.getByRole('button', { name: 'Kreyòl' }))
    expect(await screen.findByRole('heading', { name: 'Koneksyon' })).toBeTruthy()
    expect(window.localStorage.getItem('piwet.admin.locale')).toBe('ht')
    expect(document.querySelector('.admin-shell').getAttribute('lang')).toBe('ht')
  })

  it('Mon compte : Annuler retire la clé en attente, et elle seule', async () => {
    fake.auth = createFakeAuth({ session: { access_token: 'jeton-test' } })
    mockApi({ role: 'editor' })
    const user = userEvent.setup()
    renderAdmin('/admin/compte')
    await user.click(await screen.findByRole('button', { name: 'Activer' }))
    expect(await screen.findByLabelText('Code à 6 chiffres')).toBeTruthy()
    fake.auth.mfa.unenroll.mockClear()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(fake.auth.mfa.unenroll).toHaveBeenCalledTimes(1)
    expect(fake.auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'facteur-1' })
    expect(screen.queryByLabelText('Code à 6 chiffres')).toBeNull()
    expect(screen.getByRole('button', { name: 'Activer' })).toBeTruthy()
  })

  it('Mon compte : l’Éditeur peut activer la double authentification', async () => {
    fake.auth = createFakeAuth({ session: { access_token: 'jeton-test' } })
    mockApi({ role: 'editor' })
    const user = userEvent.setup()
    renderAdmin('/admin/compte')
    expect(await screen.findByRole('heading', { name: 'Mon compte' })).toBeTruthy()
    expect(screen.getByText('Non activée')).toBeTruthy()
    await user.click(await screen.findByRole('button', { name: 'Activer' }))
    await user.type(await screen.findByLabelText('Code à 6 chiffres'), GOOD_CODE)
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(await screen.findByText('Activée')).toBeTruthy()
  })
})
