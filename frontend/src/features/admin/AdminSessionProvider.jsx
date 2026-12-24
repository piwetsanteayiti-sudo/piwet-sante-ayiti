import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AdminUnauthorizedError,
  fetchAdminMe,
  redeemRecoveryCode,
  rotateTotpKey,
  setAdminTokenProvider,
  setUnauthorizedHandler,
} from '../../services/api/admin.js'
import {
  AUTH_STORAGE_KEY,
  getSupabaseAuth,
  hasAuthLinkError,
  readAuthLinkType,
} from '../../services/auth/supabase-auth.js'
import {
  IDLE_CHECK_MS,
  LAST_ACTIVITY_KEY,
  PASSWORD_SETUP_KEY,
  SIGNED_IN_STATUSES,
  authErrorReason,
  isIdle,
  normalizeRecoveryCode,
  normalizeTotpCode,
  safeQrCode,
  signInErrorReason,
  stepAfterProfile,
  stepBeforeProfile,
} from './session-logic.js'
import { AdminSessionContext } from './useAdminSession.js'

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart']
/** Écriture de l'heure d'activité au plus toutes les 5 s. */
const ACTIVITY_WRITE_MS = 5000

function readStorage(key) {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key, value) {
  try {
    if (value === null) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, value)
  } catch {
    // Stockage indisponible : la session ne survivra pas au rechargement.
  }
}

/** Heure de la dernière activité ; NaN si aucune n'est enregistrée. */
function lastActivity() {
  const raw = readStorage(LAST_ACTIVITY_KEY)
  return raw ? Number(raw) : NaN
}

function touchActivity() {
  writeStorage(LAST_ACTIVITY_KEY, String(Date.now()))
}

/**
 * Démarrage, une fois par montage : le fragment de l'URL (lien d'invitation
 * ou de réinitialisation) est lu AVANT la création du client Supabase, qui
 * l'efface ; un lien refusé (expiré) est retiré de l'URL.
 */
function bootAuth() {
  if (typeof window === 'undefined') return { auth: null, linkError: false }
  const hash = window.location.hash
  const linkType = readAuthLinkType(hash)
  if (linkType) writeStorage(PASSWORD_SETUP_KEY, linkType)
  const linkError = hasAuthLinkError(hash)
  if (linkError) {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }
  return { auth: getSupabaseAuth(), linkError }
}

/**
 * Session de l'espace /admin (M7) :
 * Supabase Auth (clé publique) → MFA si nécessaire → GET /admin/me.
 *
 * - Le rôle affiché vient de l'API (relu en base), jamais du jeton ni d'une
 *   saisie. Le menu par rôle n'est qu'un confort : l'API décide.
 * - Déconnexion : bouton, 30 min d'inactivité, 401 de l'API (jeton expiré ou
 *   révoqué, compte désactivé), fin de session Supabase (rafraîchissement
 *   impossible).
 * - Aucun message brut de Supabase n'est affiché : seulement des motifs.
 */
export function AdminSessionProvider({ children }) {
  const [boot] = useState(bootAuth)
  const [state, setState] = useState(() => ({ status: boot.auth ? 'loading' : 'unconfigured' }))
  const authRef = useRef(null)
  const runRef = useRef(0)
  const statusRef = useRef(state.status)
  const signingOutRef = useRef(false)

  const update = useCallback((next) => {
    statusRef.current = next.status
    setState(next)
  }, [])

  const clearLocal = useCallback(() => {
    writeStorage(LAST_ACTIVITY_KEY, null)
    writeStorage(PASSWORD_SETUP_KEY, null)
    writeStorage(AUTH_STORAGE_KEY, null)
  }, [])

  const signOut = useCallback(
    async (notice = 'signedOut') => {
      runRef.current += 1
      signingOutRef.current = true
      try {
        // scope local : révoque la session de cet onglet côté Supabase.
        await authRef.current?.signOut({ scope: 'local' })
      } catch {
        // Jeton déjà expiré ou réseau coupé : on efface quand même localement.
      } finally {
        signingOutRef.current = false
      }
      clearLocal()
      update({ status: 'anonymous', notice })
    },
    [clearLocal, update],
  )

  const resolve = useCallback(
    async (notice) => {
      const auth = authRef.current
      const run = ++runRef.current
      const set = (next) => {
        if (run === runRef.current) update(next)
      }
      try {
        const { data } = await auth.getSession()
        if (!data?.session) return set({ status: 'anonymous', notice })

        const last = lastActivity()
        if (isIdle(last, Date.now())) return signOut('idle')
        if (Number.isNaN(last)) touchActivity()

        const passwordSetup = readStorage(PASSWORD_SETUP_KEY)
        const { data: levels } = await auth.mfa.getAuthenticatorAssuranceLevel()
        const before = stepBeforeProfile({
          currentLevel: levels?.currentLevel,
          nextLevel: levels?.nextLevel,
          passwordSetup,
        })
        if (before) return set({ status: before, linkType: passwordSetup })

        const profile = await fetchAdminMe()
        return set({ status: stepAfterProfile(profile), profile })
      } catch (error) {
        // 401 : le gestionnaire de l'API a déjà lancé la déconnexion.
        if (error instanceof AdminUnauthorizedError) return
        set({ status: 'error' })
      }
    },
    [signOut, update],
  )

  // Branchement du jeton sur le client de l'API d'administration et suivi
  // de la session Supabase.
  useEffect(() => {
    const { auth, linkError } = boot
    if (!auth) return undefined
    authRef.current = auth

    setAdminTokenProvider(async () => {
      const { data } = await auth.getSession()
      return data?.session?.access_token ?? null
    })
    setUnauthorizedHandler(() => {
      signOut(statusRef.current === 'authenticated' ? 'expired' : 'refused')
    })

    const { data } = auth.onAuthStateChange((event) => {
      // Rappel synchrone : aucun appel Supabase ici (verrou du client), on
      // diffère le traitement.
      if (event === 'SIGNED_OUT' && !signingOutRef.current && SIGNED_IN_STATUSES.includes(statusRef.current)) {
        setTimeout(() => {
          clearLocal()
          update({ status: 'anonymous', notice: 'expired' })
        }, 0)
      }
      if (event === 'PASSWORD_RECOVERY') {
        writeStorage(PASSWORD_SETUP_KEY, 'recovery')
        setTimeout(() => resolve(), 0)
      }
    })

    // resolve() est asynchrone : l'état ne change qu'après la lecture de la
    // session Supabase (système externe).
    // oxlint-disable-next-line react/set-state-in-effect
    resolve(linkError ? 'linkInvalid' : undefined)

    return () => {
      runRef.current += 1
      data?.subscription?.unsubscribe()
      setAdminTokenProvider(null)
      setUnauthorizedHandler(null)
    }
  }, [boot, clearLocal, resolve, signOut, update])

  // Inactivité : 30 minutes sans clic, touche, molette ni toucher → déconnexion.
  const signedIn = SIGNED_IN_STATUSES.includes(state.status)
  useEffect(() => {
    if (!signedIn) return undefined
    let lastWrite = 0
    const onActivity = () => {
      const now = Date.now()
      if (now - lastWrite < ACTIVITY_WRITE_MS) return
      lastWrite = now
      touchActivity()
    }
    const check = () => {
      if (isIdle(lastActivity(), Date.now())) signOut('idle')
    }
    for (const event of ACTIVITY_EVENTS) window.addEventListener(event, onActivity, { passive: true })
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, IDLE_CHECK_MS)
    return () => {
      for (const event of ACTIVITY_EVENTS) window.removeEventListener(event, onActivity)
      document.removeEventListener('visibilitychange', check)
      window.clearInterval(timer)
    }
  }, [signedIn, signOut])

  const actions = useMemo(
    () => ({
      retry: () => resolve(),

      async signIn(email, password) {
        const { error } = await authRef.current.signInWithPassword({ email, password })
        if (error) return { error: signInErrorReason(error) }
        touchActivity()
        await resolve()
        return {}
      },

      async requestPasswordReset(email) {
        const { error } = await authRef.current.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/admin`,
        })
        // Même réponse que l'adresse existe ou non (pas d'énumération).
        return authErrorReason(error) === 'rate-limited' ? { error: 'rate-limited' } : {}
      },

      async setPassword(password) {
        const { error } = await authRef.current.updateUser({ password })
        if (error) return { error: authErrorReason(error) }
        writeStorage(PASSWORD_SETUP_KEY, null)
        await resolve()
        return {}
      },

      async verifyMfa(rawCode) {
        const code = normalizeTotpCode(rawCode)
        if (!code) return { error: 'invalid' }
        const auth = authRef.current
        const { data, error: listError } = await auth.mfa.listFactors()
        const factor = data?.totp?.find((f) => f.status === 'verified')
        if (listError || !factor) return { error: 'invalid' }
        const { error } = await auth.mfa.challengeAndVerify({ factorId: factor.id, code })
        if (error) return { error: authErrorReason(error) === 'rate-limited' ? 'rate-limited' : 'invalid' }
        await resolve()
        return {}
      },

      /**
       * Téléphone perdu : un code de secours fait retirer la clé TOTP par
       * l'API. La session est relue : un Administrateur doit alors activer
       * une nouvelle clé (écran d'activation).
       */
      async recoverWithCode(rawCode) {
        const code = normalizeRecoveryCode(rawCode)
        if (!code) return { error: 'invalid' }
        try {
          const { remaining } = await redeemRecoveryCode(code)
          // Le facteur retiré côté serveur disparaît de la session au rafraîchissement.
          await authRef.current.refreshSession()
          await resolve()
          return { remaining }
        } catch (error) {
          if (error instanceof AdminUnauthorizedError) return {}
          const status = error?.response?.status
          return { error: status === 429 ? 'rate-limited' : status === 400 ? 'invalid' : 'failed' }
        }
      },

      /**
       * Annulation d'un enrôlement : retire la clé en attente qu'il a créée,
       * et elle seule (identifiant renvoyé par enroll ; une clé vérifiée n'est
       * jamais visée). Un échec est sans conséquence : la clé non vérifiée ne
       * permet pas de se connecter et le prochain enrôlement la retire.
       */
      async cancelEnrollment(factorId) {
        if (!factorId) return
        try {
          await authRef.current.mfa.unenroll({ factorId })
        } catch {
          // Sans effet sur la session.
        }
      },

      /**
       * Démarre l'enrôlement TOTP : QR code (SVG) et clé à saisir à la main.
       * rotate : régénération depuis « Mon compte » ; l'ancienne clé reste
       * active jusqu'à la vérification de la nouvelle (nom distinct exigé
       * par Supabase pour deux facteurs du même compte).
       */
      async startEnrollment({ rotate = false } = {}) {
        const auth = authRef.current
        // Un enrôlement abandonné laisse un facteur non vérifié : on le retire.
        const { data: factors } = await auth.mfa.listFactors()
        for (const factor of factors?.all ?? []) {
          if (factor.factor_type === 'totp' && factor.status !== 'verified') {
            await auth.mfa.unenroll({ factorId: factor.id })
          }
        }
        const { data, error } = await auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: rotate ? `PIWÈT SANTE AYITI ${new Date().toISOString().slice(0, 19)}` : 'PIWÈT SANTE AYITI',
          issuer: 'PIWÈT SANTE AYITI',
        })
        const qrCode = safeQrCode(data?.totp?.qr_code)
        if (error || !data?.id || !qrCode) return { error: 'failed' }
        return { factorId: data.id, qrCode, secret: String(data.totp.secret ?? '') }
      },

      async confirmEnrollment(factorId, rawCode, { rotate = false } = {}) {
        const code = normalizeTotpCode(rawCode)
        if (!code) return { error: 'invalid' }
        const { error } = await authRef.current.mfa.challengeAndVerify({ factorId, code })
        if (error) return { error: authErrorReason(error) === 'rate-limited' ? 'rate-limited' : 'invalid' }
        if (rotate) {
          // Nouvelle clé vérifiée (session aal2) : l'API retire les anciennes.
          try {
            await rotateTotpKey(factorId)
          } catch {
            return { error: 'rotate-failed' }
          }
        }
        await resolve()
        return {}
      },

      signOut: () => signOut('signedOut'),
    }),
    [resolve, signOut],
  )

  const value = useMemo(() => ({ ...state, ...actions }), [state, actions])
  return <AdminSessionContext.Provider value={value}>{children}</AdminSessionContext.Provider>
}
