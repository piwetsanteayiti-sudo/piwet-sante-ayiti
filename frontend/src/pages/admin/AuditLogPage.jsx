import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import { auditApiParams, metadataEntries, readAuditParams, toSearch } from '../../features/admin/manage/manage-logic.js'
import { Pager, RequestState, RoleGate } from '../../features/admin/manage/ManageUi.jsx'
import { useAdminRequest } from '../../features/admin/manage/useAdminRequest.js'
import { listAdminUsers, listAuditLogs } from '../../services/api/admin.js'

/**
 * Journal d'audit (/admin/journal) : lecture seule, Administrateur (matrice,
 * notes 20 et 21). Filtres dans l'URL, contrôlés comme AuditLogsQueryDto ;
 * les détails sont affichés en texte brut.
 */
export default function AuditLogPage() {
  return (
    <RoleGate roles={['admin']}>
      <AuditLog />
    </RoleGate>
  )
}

function AuditLog() {
  const { t } = useTranslation()
  const id = useId()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = readAuditParams(searchParams)
  const [form, setForm] = useState(params)
  const key = JSON.stringify(params)
  const request = useAdminRequest(key, (signal) => listAuditLogs(auditApiParams(params), { signal }))
  const actors = useAdminRequest('actors', (signal) => listAdminUsers({ page: 1, limit: 50 }, { signal }))
  const rows = request.data?.data ?? []
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const apply = (event) => {
    event.preventDefault()
    // Valeurs relues par les mêmes règles que l'URL : une saisie invalide est ignorée.
    const next = readAuditParams(toSearch({ ...form, page: 1 }))
    setForm(next)
    setSearchParams(toSearch(next))
  }

  return (
    <>
      <h1 id={`${id}-title`}>{t('nav.audit')}</h1>
      <p className="admin-muted">{t('manage.auditIntro')}</p>
      <form className="admin-filters" role="search" onSubmit={apply}>
        <div className="admin-field">
          <label htmlFor={`${id}-action`}>{t('manage.action')}</label>
          <input id={`${id}-action`} type="text" maxLength={80} placeholder="publications.publish" value={form.action} onChange={set('action')} />
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-resource`}>{t('manage.resource')}</label>
          <input id={`${id}-resource`} type="text" maxLength={80} placeholder="publications" value={form.resource} onChange={set('resource')} />
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-actor`}>{t('manage.actor')}</label>
          <select id={`${id}-actor`} value={form.actorId} onChange={set('actorId')}>
            <option value="">{t('manage.allActors')}</option>
            {(actors.data?.data ?? []).map((user) => (
              <option key={user.id} value={user.id}>
                {user.displayName ?? user.email ?? user.id}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-from`}>{t('manage.from')}</label>
          <input id={`${id}-from`} type="date" value={form.from} onChange={set('from')} />
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-to`}>{t('manage.to')}</label>
          <input id={`${id}-to`} type="date" value={form.to} onChange={set('to')} />
        </div>
        <button type="submit" className="button-secondary">
          {t('list.apply')}
        </button>
      </form>
      <RequestState request={request}>
        <p className="admin-muted" role="status">
          {t('list.count', { count: request.data?.meta?.total ?? rows.length })}
        </p>
        {rows.length === 0 ? (
          <p className="admin-muted">{t('manage.noAudit')}</p>
        ) : (
          // Zone défilante sur petit écran, sans lien : focalisable pour défiler au clavier (WCAG 2.1.1).
          <div className="admin-table-wrap" tabIndex={0} role="group" aria-labelledby={`${id}-title`}>
            <table className="admin-table admin-table--list">
              <thead>
                <tr>
                  <th scope="col">{t('manage.date')}</th>
                  <th scope="col">{t('manage.actor')}</th>
                  <th scope="col">{t('manage.action')}</th>
                  <th scope="col">{t('manage.resource')}</th>
                  <th scope="col">{t('manage.details')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((log) => {
                  const details = metadataEntries(log.metadata)
                  return (
                    <tr key={log.id}>
                      <td>{formatAdminDate(log.createdAt)}</td>
                      <td>{log.actor ? (log.actor.displayName ?? log.actor.id) : t('manage.system')}</td>
                      <td>
                        <code>{log.action}</code>
                      </td>
                      <td>
                        {log.resource}
                        {log.resourceId && (
                          <>
                            <br />
                            <code className="admin-muted">{log.resourceId}</code>
                          </>
                        )}
                      </td>
                      <td>
                        {details.length === 0 ? (
                          '—'
                        ) : (
                          <dl className="admin-audit-details">
                            {details.map(([name, value]) => (
                              <div key={name}>
                                <dt>{name}</dt>
                                <dd>{value}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={params.page} totalPages={request.data?.meta?.totalPages} onPage={(page) => setSearchParams(toSearch({ ...params, page }))} />
      </RequestState>
    </>
  )
}
