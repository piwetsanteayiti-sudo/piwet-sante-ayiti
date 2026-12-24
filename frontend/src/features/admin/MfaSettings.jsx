import { useCallback, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { describeAdminError, fetchMfaStatus, generateRecoveryCodes } from '../../services/api/admin.js'
import { MfaEnrollment } from './AuthScreens.jsx'
import { formatAdminDate } from './content/list-params.js'

/**
 * Section « Double authentification » de « Mon compte » :
 * - état de la clé TOTP, activation (rôles sans MFA obligatoire) ou
 *   régénération de la clé (l'ancienne cesse de fonctionner une fois la
 *   nouvelle vérifiée) ;
 * - codes de secours : nombre restant, génération d'un nouveau lot montré UNE
 *   seule fois (copie, téléchargement en .txt), jamais stocké par le
 *   navigateur.
 * Les actions qui modifient la double authentification exigent une session
 * aal2 : l'API les refuse sinon.
 */
export function MfaSettings({ profile }) {
  const { t } = useTranslation()
  const titleId = useId()
  const [status, setStatus] = useState({ state: 'loading' })
  const [mode, setMode] = useState(null)
  const [codes, setCodes] = useState(null)
  const [notice, setNotice] = useState(null)
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)

  const load = useCallback((signal) => {
    fetchMfaStatus({ signal }).then(
      (data) => setStatus({ state: 'ready', data }),
      (failure) => {
        if (failure?.name !== 'CanceledError') setStatus({ state: 'error' })
      },
    )
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  const done = (message) => {
    setMode(null)
    setNotice(message)
    load()
  }

  const generate = async () => {
    setPending(true)
    setError(null)
    try {
      const result = await generateRecoveryCodes()
      setCodes(result.codes)
      setMode(null)
      setNotice(null)
      load()
    } catch (failure) {
      setError(describeAdminError(failure).key)
    } finally {
      setPending(false)
    }
  }

  const data = status.state === 'ready' ? status.data : null
  const aal2 = profile.aal === 'aal2'

  return (
    <section className="admin-card admin-mfa" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('mfaSettings.title')}</h2>
      {status.state === 'loading' && <p role="status">{t('mfaSettings.loading')}</p>}
      {status.state === 'error' && (
        <p className="admin-alert admin-alert--error" role="alert">
          {t('mfaSettings.error')}{' '}
          <button type="button" className="admin-link-button" onClick={() => load()}>
            {t('dashboard.retry')}
          </button>
        </p>
      )}
      {notice && (
        <p className="admin-alert" role="status">
          {t(`mfaSettings.${notice}`)}
        </p>
      )}
      {error && (
        <p className="admin-alert admin-alert--error" role="alert">
          {t(error)}
        </p>
      )}

      {data && !data.totpEnabled && (
        <div className="admin-mfa__block">
          <p>{t('account.mfaRecommended')}</p>
          {mode === 'enroll' ? (
            <MfaEnrollment onCancel={() => setMode(null)} onDone={() => done('enabled')} />
          ) : (
            <button type="button" className="button-cta" onClick={() => setMode('enroll')}>
              {t('mfa.start')}
            </button>
          )}
        </div>
      )}

      {data?.totpEnabled && (
        <>
          <div className="admin-mfa__block">
            <h3>{t('mfaSettings.keyTitle')}</h3>
            <p>
              {data.enrolledAt
                ? t('mfaSettings.keySince', { date: formatAdminDate(data.enrolledAt) })
                : t('account.mfaOn')}
            </p>
            <p className="admin-field__hint">{t('mfaSettings.keyText')}</p>
            {mode === 'rotate' ? (
              <MfaEnrollment rotate onCancel={() => setMode(null)} onDone={() => done('rotated')} />
            ) : (
              <button type="button" className="button-secondary" disabled={!aal2} onClick={() => setMode('rotate')}>
                {t('mfaSettings.rotate')}
              </button>
            )}
          </div>

          <div className="admin-mfa__block">
            <h3>{t('mfaSettings.codesTitle')}</h3>
            <p>
              {data.remaining > 0
                ? t('mfaSettings.codesRemaining', { count: data.remaining })
                : t('mfaSettings.codesNone')}
              {data.remaining > 0 && data.generatedAt && (
                <> {t('mfaSettings.codesGenerated', { date: formatAdminDate(data.generatedAt) })}</>
              )}
            </p>
            <p className="admin-field__hint">{t('mfaSettings.codesText')}</p>

            {codes ? (
              <RecoveryCodes codes={codes} onClose={() => setCodes(null)} />
            ) : mode === 'confirm' ? (
              <div className="admin-alert" role="alertdialog" aria-label={t('mfaSettings.generate')}>
                <p>{t('mfaSettings.confirmText', { count: data.remaining })}</p>
                <div className="admin-actions">
                  <button type="button" className="button-cta" disabled={pending} onClick={generate}>
                    {t('mfaSettings.confirm')}
                  </button>
                  <button type="button" className="button-secondary" onClick={() => setMode(null)}>
                    {t('mfa.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="button-cta"
                disabled={!aal2 || pending}
                onClick={() => (data.remaining > 0 ? setMode('confirm') : generate())}
              >
                {t('mfaSettings.generate')}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}

/** Codes en clair, affichés une seule fois. */
function RecoveryCodes({ codes, onClose }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const text = `${t('mfaSettings.fileHeader')}\n\n${codes.join('\n')}\n`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'piwet-sante-ayiti-codes-de-secours.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="admin-recovery">
      <p className="admin-alert admin-alert--warning" role="alert">
        {t('mfaSettings.codesOnce')}
      </p>
      <ol className="admin-recovery__codes">
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ol>
      <div className="admin-actions">
        <button type="button" className="button-secondary" onClick={copy}>
          {copied ? t('mfaSettings.copied') : t('mfaSettings.copy')}
        </button>
        <button type="button" className="button-secondary" onClick={download}>
          {t('mfaSettings.download')}
        </button>
        <button type="button" className="button-cta" onClick={onClose}>
          {t('mfaSettings.saved')}
        </button>
      </div>
    </div>
  )
}
