import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PASSWORD_MIN_LENGTH, missingPasswordClasses } from './session-logic.js'
import { useAdminSession } from './useAdminSession.js'

/**
 * Écrans d'authentification de /admin : connexion, mot de passe oublié,
 * choix du mot de passe (invitation, réinitialisation), code MFA,
 * activation du MFA. Les erreurs affichées sont des motifs génériques, jamais
 * le message brut de Supabase ; aucune saisie n'est journalisée ni stockée.
 */

const NOTICES = ['idle', 'expired', 'refused', 'signedOut', 'linkInvalid']

const ERROR_KEYS = {
  login: { invalid: 'login.invalid', 'rate-limited': 'login.rateLimited', unavailable: 'login.unavailable' },
  password: {
    weak: 'password.weak',
    same: 'password.same',
    failed: 'password.failed',
    'rate-limited': 'login.rateLimited',
  },
  mfa: { invalid: 'mfa.invalid', 'rate-limited': 'mfa.rateLimited', 'rotate-failed': 'mfa.rotateFailed' },
  recovery: { invalid: 'recovery.invalid', 'rate-limited': 'recovery.rateLimited', failed: 'recovery.failed' },
}

function Field({ label, hint, ...input }) {
  const id = useId()
  return (
    <div className="admin-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="admin-field__hint">
          {hint}
        </p>
      )}
    </div>
  )
}

function FormError({ message }) {
  return message ? (
    <p className="admin-alert admin-alert--error" role="alert">
      {message}
    </p>
  ) : null
}

function AuthCard({ title, children }) {
  const id = useId()
  return (
    <section className="admin-auth" aria-labelledby={id}>
      <h1 id={id}>{title}</h1>
      {children}
    </section>
  )
}

/** Soumission avec état « en cours » ; onSubmit renvoie { error? }. */
function useSubmit(handler) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const submit = async (event) => {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    try {
      const result = await handler()
      if (result?.error) setError(result.error)
    } catch {
      setError('failed')
    } finally {
      setPending(false)
    }
  }
  return { pending, error, setError, submit }
}

export function LoginScreen() {
  const { t } = useTranslation()
  const session = useAdminSession()
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)

  const login = useSubmit(() => session.signIn(email.trim(), password))
  const forgot = useSubmit(async () => {
    const result = await session.requestPasswordReset(email.trim())
    if (!result.error) setSent(true)
    return result
  })

  if (mode === 'forgot') {
    return (
      <AuthCard title={t('forgot.title')}>
        {sent ? (
          <p className="admin-alert" role="status">
            {t('forgot.sent')}
          </p>
        ) : (
          <form onSubmit={forgot.submit}>
            <p>{t('forgot.text')}</p>
            <Field
              label={t('login.email')}
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <FormError message={forgot.error && t(ERROR_KEYS.login[forgot.error] ?? 'login.rateLimited')} />
            <button type="submit" className="button-cta" disabled={forgot.pending}>
              {t('forgot.submit')}
            </button>
          </form>
        )}
        <p>
          <button
            type="button"
            className="admin-link-button"
            onClick={() => {
              setMode('login')
              setSent(false)
            }}
          >
            {t('forgot.back')}
          </button>
        </p>
      </AuthCard>
    )
  }

  const notice = NOTICES.includes(session.notice) ? session.notice : null
  return (
    <AuthCard title={t('login.title')}>
      {notice && (
        <p className="admin-alert" role="status">
          {t(`notice.${notice}`)}
        </p>
      )}
      <form onSubmit={login.submit}>
        <Field
          label={t('login.email')}
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label={t('login.password')}
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <FormError message={login.error && t(ERROR_KEYS.login[login.error] ?? 'login.invalid')} />
        <button type="submit" className="button-cta" disabled={login.pending}>
          {login.pending ? t('login.submitting') : t('login.submit')}
        </button>
      </form>
      <p>
        <button type="button" className="admin-link-button" onClick={() => setMode('forgot')}>
          {t('login.forgot')}
        </button>
      </p>
      <p className="admin-muted">{t('login.noSignup')}</p>
    </AuthCard>
  )
}

export function SetPasswordScreen() {
  const { t } = useTranslation()
  const session = useAdminSession()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [missing, setMissing] = useState([])
  const form = useSubmit(() => {
    if (password.length < PASSWORD_MIN_LENGTH) return { error: 'too-short' }
    const absent = missingPasswordClasses(password)
    setMissing(absent)
    if (absent.length) return { error: 'missing' }
    if (password !== confirm) return { error: 'mismatch' }
    return session.setPassword(password)
  })
  const localErrors = { 'too-short': 'password.tooShort', mismatch: 'password.mismatch' }
  const errorKey = form.error && (localErrors[form.error] ?? ERROR_KEYS.password[form.error] ?? 'password.failed')
  const errorMessage =
    form.error === 'missing'
      ? t('password.missing', { list: missing.map((name) => t(`password.classes.${name}`)).join(', ') })
      : errorKey && t(errorKey)

  return (
    <AuthCard title={t(session.linkType === 'invite' ? 'password.titleInvite' : 'password.titleRecovery')}>
      <form onSubmit={form.submit}>
        <Field
          label={t('password.new')}
          hint={t('password.hint')}
          type="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={200}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Field
          label={t('password.confirm')}
          type="password"
          autoComplete="new-password"
          required
          maxLength={200}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <FormError message={errorMessage} />
        <button type="submit" className="button-cta" disabled={form.pending}>
          {t('password.submit')}
        </button>
      </form>
      <p>
        <button type="button" className="admin-link-button" onClick={session.signOut}>
          {t('session.logout')}
        </button>
      </p>
    </AuthCard>
  )
}

function CodeField({ value, onChange }) {
  const { t } = useTranslation()
  return (
    <Field
      label={t('mfa.code')}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9 ]*"
      required
      maxLength={7}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

export function MfaChallengeScreen() {
  const { t } = useTranslation()
  const session = useAdminSession()
  const [code, setCode] = useState('')
  const [recovery, setRecovery] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState('')
  const form = useSubmit(() => session.verifyMfa(code))
  const recover = useSubmit(() => session.recoverWithCode(recoveryCode))

  if (recovery) {
    return (
      <AuthCard title={t('recovery.title')}>
        <form onSubmit={recover.submit}>
          <p>{t('recovery.text')}</p>
          <Field
            label={t('recovery.code')}
            hint={t('recovery.hint')}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            maxLength={19}
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value)}
          />
          <FormError message={recover.error && t(ERROR_KEYS.recovery[recover.error] ?? 'recovery.failed')} />
          <button type="submit" className="button-cta" disabled={recover.pending}>
            {t('recovery.submit')}
          </button>
        </form>
        <p>
          <button type="button" className="admin-link-button" onClick={() => setRecovery(false)}>
            {t('recovery.back')}
          </button>
        </p>
      </AuthCard>
    )
  }

  return (
    <AuthCard title={t('mfa.challengeTitle')}>
      <form onSubmit={form.submit}>
        <p>{t('mfa.challengeText')}</p>
        <CodeField value={code} onChange={setCode} />
        <FormError message={form.error && t(ERROR_KEYS.mfa[form.error] ?? 'mfa.invalid')} />
        <button type="submit" className="button-cta" disabled={form.pending}>
          {t('mfa.verify')}
        </button>
      </form>
      <p>
        <button type="button" className="admin-link-button" onClick={() => setRecovery(true)}>
          {t('recovery.open')}
        </button>
      </p>
      <p>
        <button type="button" className="admin-link-button" onClick={session.signOut}>
          {t('session.logout')}
        </button>
      </p>
    </AuthCard>
  )
}

/**
 * Activation du TOTP. required : rôle Administrateur (obligatoire, écran
 * plein) ; sinon proposé depuis « Mon compte », avec un bouton Annuler.
 * rotate : régénération de la clé depuis « Mon compte » ; l'ancienne clé
 * fonctionne jusqu'à la vérification de la nouvelle. onDone : après succès.
 */
export function MfaEnrollment({ required = false, rotate = false, onCancel, onDone }) {
  const { t } = useTranslation()
  const session = useAdminSession()
  const [enrollment, setEnrollment] = useState(null)
  const [startError, setStartError] = useState(false)
  const [code, setCode] = useState('')
  const form = useSubmit(async () => {
    const result = await session.confirmEnrollment(enrollment.factorId, code, { rotate })
    if (!result.error) onDone?.()
    return result
  })

  const { startEnrollment, cancelEnrollment } = session
  useEffect(() => {
    let active = true
    startEnrollment({ rotate }).then(
      (result) => {
        // Annulé avant la fin de l'enrôlement : la clé créée est retirée.
        if (!active) return void cancelEnrollment(result?.factorId)
        if (result.error) setStartError(true)
        else setEnrollment(result)
      },
      () => active && setStartError(true),
    )
    return () => {
      active = false
    }
  }, [startEnrollment, cancelEnrollment, rotate])

  const cancel = () => {
    cancelEnrollment(enrollment?.factorId)
    onCancel?.()
  }

  return (
    <>
      {required && <p className="admin-alert">{t('mfa.enrollRequired')}</p>}
      {startError && <FormError message={t('mfa.enrollFailed')} />}
      {enrollment && (
        <form onSubmit={form.submit}>
          <ol className="admin-steps">
            <li>
              <p>{t('mfa.enrollStep1')}</p>
              <img className="admin-qr" src={enrollment.qrCode} alt={t('mfa.qrAlt')} width="200" height="200" />
              <p>
                {t('mfa.enrollSecret')} <code className="admin-secret">{enrollment.secret}</code>
              </p>
            </li>
            <li>
              <p>{t('mfa.enrollStep2')}</p>
              <CodeField value={code} onChange={setCode} />
            </li>
          </ol>
          <FormError message={form.error && t(ERROR_KEYS.mfa[form.error] ?? 'mfa.invalid')} />
          <button type="submit" className="button-cta" disabled={form.pending}>
            {t('mfa.verify')}
          </button>
        </form>
      )}
      <p>
        {required ? (
          <button type="button" className="admin-link-button" onClick={session.signOut}>
            {t('session.logout')}
          </button>
        ) : (
          <button type="button" className="admin-link-button" onClick={cancel}>
            {t('mfa.cancel')}
          </button>
        )}
      </p>
    </>
  )
}

export function MfaEnrollScreen() {
  const { t } = useTranslation()
  return (
    <AuthCard title={t('mfa.enrollTitle')}>
      <MfaEnrollment required />
    </AuthCard>
  )
}
