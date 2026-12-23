import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import { MANAGE_PAGE_SIZE, SUBSCRIBER_STATUSES, readNewsletterParams, toSearch } from '../../features/admin/manage/manage-logic.js'
import { Pager, RequestState, RoleGate } from '../../features/admin/manage/ManageUi.jsx'
import { useAdminRequest } from '../../features/admin/manage/useAdminRequest.js'
import {
  deleteNewsletterSubscriber,
  describeAdminError,
  exportNewsletterCsv,
  listNewsletterSubscribers,
  unsubscribeNewsletterSubscriber,
} from '../../services/api/admin.js'

const EXPORT_FILENAME = 'infolettre-abonnes-confirmes.csv'

/** Couleur de badge existante pour chaque statut d'abonné. */
const BADGE = { pending: 'review', confirmed: 'published', unsubscribed: 'archived' }

/** Retour d'une action : succès (clé de message) ou erreur décrite par describeAdminError. */
function Feedback({ state }) {
  const { t } = useTranslation()
  if (state.status === 'saved') {
    return (
      <p className="admin-alert" role="status">
        {t(state.key)}
      </p>
    )
  }
  if (state.status === 'error') {
    return (
      <p className="admin-alert admin-alert--error" role="alert">
        {t(state.key)}
        {state.detail ? ` ${state.detail}` : ''}
      </p>
    )
  }
  return null
}

/**
 * Infolettre (/admin/infolettre, M8) : Administrateur seul (matrice,
 * « Infolettre », notes 13 et 14). Liste filtrable, désabonnement et
 * suppression confirmés, export CSV des abonnés confirmés. Aucune adresse
 * dans l'URL hors recherche saisie, ni dans le stockage du navigateur.
 */
export default function NewsletterAdminPage() {
  return (
    <RoleGate roles={['admin']}>
      <NewsletterAdmin />
    </RoleGate>
  )
}

function NewsletterAdmin() {
  const { t } = useTranslation()
  const statusId = useId()
  const searchId = useId()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = readNewsletterParams(searchParams)
  const [feedback, setFeedback] = useState({ status: 'idle' })
  const request = useAdminRequest(`${params.page}|${params.status}|${params.q}`, (signal) =>
    listNewsletterSubscribers(
      {
        page: params.page,
        limit: MANAGE_PAGE_SIZE,
        ...(params.status ? { status: params.status } : {}),
        ...(params.q ? { q: params.q } : {}),
      },
      { signal },
    ),
  )
  const rows = request.data?.data ?? []
  const counts = request.data?.counts
  const go = (changes) => setSearchParams(toSearch({ ...params, page: 1, ...changes }))

  const onSearch = (event) => {
    event.preventDefault()
    go({ q: String(new FormData(event.currentTarget).get('q') ?? '').trim().slice(0, 100) })
  }

  const download = async () => {
    setFeedback({ status: 'saving' })
    try {
      const blob = await exportNewsletterCsv()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = EXPORT_FILENAME
      document.body.append(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setFeedback({ status: 'saved', key: 'manage.newsletter.exported' })
    } catch (error) {
      setFeedback({ status: 'error', ...describeAdminError(error) })
    }
  }

  return (
    <>
      <h1>{t('nav.newsletter')}</h1>
      <p className="admin-muted">{t('manage.newsletter.intro')}</p>
      {counts && (
        <ul className="admin-newsletter-counts" aria-label={t('manage.newsletter.countsLabel')}>
          {SUBSCRIBER_STATUSES.map((status) => (
            <li key={status}>
              <strong>{counts[status] ?? 0}</strong> {t(`manage.newsletter.status.${status}`)}
            </li>
          ))}
        </ul>
      )}
      <div className="admin-actions">
        <button type="button" className="button-secondary" onClick={download} disabled={feedback.status === 'saving'}>
          {t('manage.newsletter.export')}
        </button>
      </div>
      <p className="admin-muted">{t('manage.newsletter.exportHint')}</p>
      <Feedback state={feedback} />

      <div className="admin-filters">
        <div className="admin-field">
          <label htmlFor={statusId}>{t('list.status')}</label>
          <select id={statusId} value={params.status} onChange={(e) => go({ status: e.target.value })}>
            <option value="">{t('list.allStatuses')}</option>
            {SUBSCRIBER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`manage.newsletter.status.${status}`)}
              </option>
            ))}
          </select>
        </div>
        <form role="search" className="admin-field" onSubmit={onSearch}>
          <label htmlFor={searchId}>{t('manage.newsletter.search')}</label>
          <input id={searchId} key={params.q} name="q" type="search" defaultValue={params.q} maxLength={100} />
        </form>
      </div>

      <RequestState request={request}>
        <p className="admin-muted" role="status">
          {t('list.count', { count: request.data?.meta?.total ?? rows.length })}
        </p>
        {rows.length === 0 ? (
          <p className="admin-muted">{t('manage.newsletter.empty')}</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table--list">
              <thead>
                <tr>
                  <th scope="col">{t('manage.email')}</th>
                  <th scope="col">{t('manage.language')}</th>
                  <th scope="col">{t('list.status')}</th>
                  <th scope="col">{t('manage.newsletter.subscribedAt')}</th>
                  <th scope="col">{t('manage.newsletter.confirmedAt')}</th>
                  <th scope="col">{t('manage.newsletter.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((subscriber) => (
                  <tr key={subscriber.id}>
                    <th scope="row">{subscriber.email}</th>
                    <td>{t(`locales.${subscriber.locale}`, { defaultValue: subscriber.locale })}</td>
                    <td>
                      <span className={`admin-badge admin-badge--${BADGE[subscriber.status]}`}>
                        {t(`manage.newsletter.status.${subscriber.status}`)}
                      </span>
                    </td>
                    <td>{formatAdminDate(subscriber.createdAt)}</td>
                    <td>{subscriber.confirmedAt ? formatAdminDate(subscriber.confirmedAt) : '—'}</td>
                    <td>
                      <RowActions
                        subscriber={subscriber}
                        onDone={(key) => {
                          setFeedback({ status: 'saved', key })
                          request.retry()
                        }}
                        onError={setFeedback}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={params.page} totalPages={request.data?.meta?.totalPages} onPage={(page) => go({ page })} />
      </RequestState>
    </>
  )
}

/** Désabonner ou supprimer un abonné, chaque action après confirmation. */
function RowActions({ subscriber, onDone, onError }) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(null)
  const [busy, setBusy] = useState(false)

  const run = async (action) => {
    setBusy(true)
    try {
      if (action === 'unsubscribe') await unsubscribeNewsletterSubscriber(subscriber.id)
      else await deleteNewsletterSubscriber(subscriber.id)
      setConfirming(null)
      onDone(action === 'unsubscribe' ? 'manage.newsletter.unsubscribed' : 'manage.newsletter.deleted')
    } catch (error) {
      setConfirming(null)
      onError({ status: 'error', ...describeAdminError(error) })
    } finally {
      setBusy(false)
    }
  }

  if (confirming) {
    const question = t(`manage.newsletter.${confirming}Confirm`, { email: subscriber.email })
    return (
      <div className="admin-actions" role="group" aria-label={question}>
        <span>{question}</span>
        <button type="button" className="button-cta" disabled={busy} onClick={() => run(confirming)}>
          {t(`manage.newsletter.${confirming}Yes`)}
        </button>
        <button type="button" className="button-secondary" onClick={() => setConfirming(null)}>
          {t('manage.newsletter.cancel')}
        </button>
      </div>
    )
  }
  return (
    <div className="admin-actions">
      {subscriber.status !== 'unsubscribed' && (
        <button type="button" className="button-secondary" onClick={() => setConfirming('unsubscribe')}>
          {t('manage.newsletter.unsubscribe')}
        </button>
      )}
      <button type="button" className="button-secondary" onClick={() => setConfirming('delete')}>
        {t('manage.newsletter.delete')}
      </button>
    </div>
  )
}
