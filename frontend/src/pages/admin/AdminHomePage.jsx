import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { fetchAdminDashboard } from '../../services/api/admin.js'

/**
 * Tableau de bord (§ 11.1) : contenus par statut, traductions incomplètes et,
 * pour l'Administrateur seulement, messages de contact par état. L'API ne
 * renvoie que des nombres ; la présence de `messages` dépend du rôle relu en
 * base par l'API, pas du navigateur.
 */
const RESOURCES = [
  'pages',
  'about_values',
  'about_governance',
  'navigation',
  'expertise',
  'services',
  'publications',
  'news',
  'partnership_types',
  'partnership_axes',
  'founder',
]
const STATUSES = ['draft', 'review', 'published', 'archived']
const MESSAGE_STATUSES = ['new', 'in_progress', 'handled', 'archived']

function count(value) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0
}

export default function AdminHomePage() {
  const { t, i18n } = useTranslation()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ attempt: -1, status: 'loading', data: null })

  useEffect(() => {
    const controller = new AbortController()
    fetchAdminDashboard({ signal: controller.signal }).then(
      (data) => !controller.signal.aborted && setResult({ attempt, status: 'success', data }),
      () => !controller.signal.aborted && setResult({ attempt, status: 'error', data: null }),
    )
    return () => controller.abort()
  }, [attempt])

  const current = result.attempt === attempt ? result : { status: 'loading', data: null }
  const format = (n) => count(n).toLocaleString(i18n.language === 'ht' ? 'fr-HT' : 'fr-FR')

  return (
    <>
      <h1>{t('dashboard.title')}</h1>
      {current.status === 'loading' && (
        <p className="admin-muted" role="status">
          {t('dashboard.loading')}
        </p>
      )}
      {current.status === 'error' && (
        <div className="admin-alert admin-alert--error" role="alert">
          <p>{t('dashboard.error')}</p>
          <button type="button" className="button-secondary" onClick={() => setAttempt((n) => n + 1)}>
            {t('dashboard.retry')}
          </button>
        </div>
      )}
      {current.status === 'success' && (
        <>
          <section className="admin-cards" aria-label={t('dashboard.title')}>
            <div className="admin-card">
              <h2>{t('dashboard.translations')}</h2>
              <p className="admin-card__value">{format(current.data?.translations?.incomplete)}</p>
              <p className="admin-muted">
                {count(current.data?.translations?.incomplete) > 0
                  ? t('dashboard.translationsCount', { count: count(current.data?.translations?.incomplete) })
                  : t('dashboard.translationsNone')}
              </p>
              <p>
                <Link to="/admin/traductions">{t('dashboard.seeTranslations')}</Link>
              </p>
            </div>
            {current.data?.messages && (
              <div className="admin-card">
                <h2>{t('dashboard.messages')}</h2>
                <p className="admin-card__value">{format(current.data.messages.new)}</p>
                <ul className="admin-card__list">
                  {MESSAGE_STATUSES.map((status) => (
                    <li key={status}>
                      {t(`messageStatus.${status}`)} : {format(current.data.messages[status])}
                    </li>
                  ))}
                </ul>
                <p>
                  <Link to="/admin/messages?status=new">{t('dashboard.seeMessages')}</Link>
                </p>
              </div>
            )}
          </section>

          <section aria-labelledby="dashboard-content">
            <h2 id="dashboard-content">{t('dashboard.content')}</h2>
            {/* Zone défilante sur petit écran, sans lien : focalisable pour défiler au clavier (WCAG 2.1.1). */}
            <div className="admin-table-wrap" tabIndex={0} role="group" aria-labelledby="dashboard-content">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">{t('dashboard.resource')}</th>
                    {STATUSES.map((status) => (
                      <th key={status} scope="col">
                        {t(`status.${status}`)}
                      </th>
                    ))}
                    <th scope="col">{t('dashboard.total')}</th>
                    <th scope="col">{t('dashboard.translations')}</th>
                  </tr>
                </thead>
                <tbody>
                  {RESOURCES.map((resource) => {
                    const row = current.data?.content?.[resource] ?? {}
                    return (
                      <tr key={resource}>
                        <th scope="row">{t(`resources.${resource}`)}</th>
                        {STATUSES.map((status) => (
                          <td key={status}>{format(row[status])}</td>
                        ))}
                        <td>{format(row.total)}</td>
                        <td>{format(current.data?.translations?.byResource?.[resource])}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  )
}
