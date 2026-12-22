import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import { CONTACT_STATUSES, MANAGE_PAGE_SIZE, readMessageParams, toSearch } from '../../features/admin/manage/manage-logic.js'
import { MessageBadge, Pager, RequestState, RoleGate } from '../../features/admin/manage/ManageUi.jsx'
import { useAdminRequest } from '../../features/admin/manage/useAdminRequest.js'
import { listContactMessages } from '../../services/api/admin.js'

/**
 * Messages de contact (/admin/messages) : Administrateur seul (matrice,
 * note 10). Le contenu du message n'est pas dans la liste ; aucune donnée
 * n'est gardée dans le navigateur (URL : page et état seulement).
 */
export default function MessagesListPage() {
  return (
    <RoleGate roles={['admin']}>
      <MessagesList />
    </RoleGate>
  )
}

function MessagesList() {
  const { t } = useTranslation()
  const statusId = useId()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = readMessageParams(searchParams)
  const request = useAdminRequest(`${params.page}|${params.status}`, (signal) =>
    listContactMessages({ page: params.page, limit: MANAGE_PAGE_SIZE, ...(params.status ? { status: params.status } : {}) }, { signal }),
  )
  const rows = request.data?.data ?? []
  const go = (changes) => setSearchParams(toSearch({ ...params, page: 1, ...changes }))

  return (
    <>
      <h1>{t('nav.messages')}</h1>
      <p className="admin-muted">{t('manage.messagesIntro')}</p>
      <div className="admin-filters">
        <div className="admin-field">
          <label htmlFor={statusId}>{t('list.status')}</label>
          <select id={statusId} value={params.status} onChange={(e) => go({ status: e.target.value })}>
            <option value="">{t('list.allStatuses')}</option>
            {CONTACT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`manage.messageStatus.${status}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <RequestState request={request}>
        <p className="admin-muted" role="status">
          {t('list.count', { count: request.data?.meta?.total ?? rows.length })}
        </p>
        {rows.length === 0 ? (
          <p className="admin-muted">{t('manage.noMessages')}</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table--list">
              <thead>
                <tr>
                  <th scope="col">{t('manage.reference')}</th>
                  <th scope="col">{t('manage.receivedAt')}</th>
                  <th scope="col">{t('manage.sender')}</th>
                  <th scope="col">{t('manage.organization')}</th>
                  <th scope="col">{t('manage.subject')}</th>
                  <th scope="col">{t('list.status')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((message) => (
                  <tr key={message.id}>
                    <th scope="row">
                      <Link to={`/admin/messages/${message.id}`}>{message.reference}</Link>
                    </th>
                    <td>{formatAdminDate(message.createdAt)}</td>
                    <td>{message.fullName}</td>
                    <td>{message.organization}</td>
                    <td>{t(`manage.subjects.${message.subject}`, { defaultValue: message.subject })}</td>
                    <td>
                      <MessageBadge status={message.status} />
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
