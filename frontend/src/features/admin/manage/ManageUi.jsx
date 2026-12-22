import { useTranslation } from 'react-i18next'
import { useAdminSession } from '../useAdminSession.js'

/** États de chargement communs (chargement, erreur avec relance, accès refusé). */
export function RequestState({ request, children }) {
  const { t } = useTranslation()
  if (request.status === 'loading') {
    return (
      <p className="admin-muted" role="status">
        {t('dashboard.loading')}
      </p>
    )
  }
  if (request.status === 'forbidden') {
    return (
      <p className="admin-alert admin-alert--error" role="alert">
        {t('errors.forbidden')}
      </p>
    )
  }
  if (request.status === 'error') {
    return (
      <div className="admin-alert admin-alert--error" role="alert">
        <p>{t('dashboard.error')}</p>
        <button type="button" className="button-secondary" onClick={request.retry}>
          {t('dashboard.retry')}
        </button>
      </div>
    )
  }
  return children
}

/** Écran réservé à certains rôles (confort : l'API refuse aussi, 403). */
export function RoleGate({ roles, children }) {
  const { t } = useTranslation()
  const { profile } = useAdminSession()
  if (!roles.includes(profile?.role)) {
    return (
      <>
        <h1>{t('errors.forbidden')}</h1>
        <p className="admin-muted">{t('manage.adminOnly')}</p>
      </>
    )
  }
  return children
}

export function Pager({ page, totalPages, onPage }) {
  const { t } = useTranslation()
  if (!totalPages || totalPages <= 1) return null
  return (
    <nav className="admin-pagination" aria-label={t('list.pagination')}>
      <button type="button" className="button-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t('list.previous')}
      </button>
      <span>{t('list.page', { page, total: totalPages })}</span>
      <button type="button" className="button-secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        {t('list.next')}
      </button>
    </nav>
  )
}

/** État d'un message de contact. */
export function MessageBadge({ status }) {
  const { t } = useTranslation()
  return <span className={`admin-badge admin-badge--msg-${status}`}>{t(`manage.messageStatus.${status}`)}</span>
}
