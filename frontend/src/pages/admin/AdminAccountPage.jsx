import { useTranslation } from 'react-i18next'
import { MfaSettings } from '../../features/admin/MfaSettings.jsx'
import { useAdminSession } from '../../features/admin/useAdminSession.js'

/**
 * Mon compte : nom, rôle (lus par l'API) et double authentification
 * (activation, régénération de la clé, codes de secours). L'Administrateur
 * l'a forcément activée (sinon il n'arrive pas jusqu'ici) ; l'Éditeur et le
 * Traducteur peuvent l'activer.
 */
export default function AdminAccountPage() {
  const { t } = useTranslation()
  const { profile } = useAdminSession()
  if (!profile) return null

  return (
    <>
      <h1>{t('account.title')}</h1>
      <dl className="admin-details">
        <dt>{t('account.name')}</dt>
        <dd>{profile.displayName ?? t('account.noName')}</dd>
        <dt>{t('account.role')}</dt>
        <dd>{t(`roles.${profile.role}`)}</dd>
        <dt>{t('account.mfa')}</dt>
        <dd>{profile.aal === 'aal2' ? t('account.mfaOn') : t('account.mfaOff')}</dd>
      </dl>
      <MfaSettings profile={profile} />
    </>
  )
}
