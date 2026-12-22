import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MfaEnrollment } from '../../features/admin/AuthScreens.jsx'
import { useAdminSession } from '../../features/admin/useAdminSession.js'

/**
 * Mon compte : nom, rôle (lus par l'API) et état de la double
 * authentification. L'Administrateur l'a forcément activée (sinon il n'arrive
 * pas jusqu'ici) ; l'Éditeur et le Traducteur peuvent l'activer.
 */
export default function AdminAccountPage() {
  const { t } = useTranslation()
  const { profile } = useAdminSession()
  const [enrolling, setEnrolling] = useState(false)
  if (!profile) return null
  const mfaOn = profile.aal === 'aal2'

  return (
    <>
      <h1>{t('account.title')}</h1>
      <dl className="admin-details">
        <dt>{t('account.name')}</dt>
        <dd>{profile.displayName ?? t('account.noName')}</dd>
        <dt>{t('account.role')}</dt>
        <dd>{t(`roles.${profile.role}`)}</dd>
        <dt>{t('account.mfa')}</dt>
        <dd>{mfaOn ? t('account.mfaOn') : t('account.mfaOff')}</dd>
      </dl>
      {!mfaOn && !enrolling && (
        <section className="admin-card" aria-labelledby="account-mfa">
          <h2 id="account-mfa">{t('mfa.enrollTitle')}</h2>
          <p>{t('account.mfaRecommended')}</p>
          <button type="button" className="button-cta" onClick={() => setEnrolling(true)}>
            {t('mfa.start')}
          </button>
        </section>
      )}
      {!mfaOn && enrolling && (
        <section className="admin-card" aria-label={t('mfa.enrollTitle')}>
          <MfaEnrollment onCancel={() => setEnrolling(false)} />
        </section>
      )}
    </>
  )
}
