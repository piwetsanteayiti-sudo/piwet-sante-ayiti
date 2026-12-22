import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { ContentTabs, StatusBadge } from '../../features/admin/content/ContentTabs.jsx'
import {
  apiListParams,
  formatAdminDate,
  paginateLocally,
  readListParams,
  toSearchParams,
} from '../../features/admin/content/list-params.js'
import {
  CONTENT_LOCALES,
  CONTENT_STATUSES,
  can,
  completeLocales,
  displayLabel,
} from '../../features/admin/content/resources.js'
import { useRouteResource } from '../../features/admin/content/useRouteResource.js'
import { useAdminSession } from '../../features/admin/useAdminSession.js'
import { fetchAdminOverview, listAdminContent } from '../../services/api/admin.js'

/**
 * Liste d'un contenu (§ 11.1) : recherche dans l'identifiant, filtre par
 * statut, tri, pagination (état dans l'URL), langues traduites, lien vers
 * l'éditeur. Le bouton « Nouveau » suit la matrice (confort : l'API décide).
 */
export default function ContentListPage() {
  const resource = useRouteResource('admin-list-')
  return resource ? <ContentList key={resource.key} resource={resource} /> : null
}

function ContentList({ resource }) {
  const { t, i18n } = useTranslation()
  const { profile } = useAdminSession()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = readListParams(searchParams, resource)
  const key = JSON.stringify(params)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, status: 'loading' })
  const [query, setQuery] = useState(params.q)
  const searchId = useId()
  const statusId = useId()
  const sortId = useId()

  useEffect(() => {
    const controller = new AbortController()
    const load =
      resource.mode === 'overview'
        ? fetchAdminOverview(resource, { signal: controller.signal }).then((data) =>
            paginateLocally(Array.isArray(data?.[resource.overviewKey]) ? data[resource.overviewKey] : [], params, resource.idField),
          )
        : listAdminContent(resource, apiListParams(params), { signal: controller.signal })
    load.then(
      (data) => !controller.signal.aborted && setResult({ key, status: 'success', data }),
      () => !controller.signal.aborted && setResult({ key, status: 'error' }),
    )
    return () => controller.abort()
    // params est dérivé de key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt, resource])

  const current = result.key === key ? result : { status: 'loading' }
  const rows = current.status === 'success' && Array.isArray(current.data?.data) ? current.data.data : []
  const meta = current.data?.meta
  const update = (changes) => setSearchParams(toSearchParams({ ...params, page: 1, ...changes }))
  const sortValue = params.sort ? `${params.sort}:${params.order || 'asc'}` : ''

  return (
    <>
      <ContentTabs resource={resource} />
      <div className="admin-page-head">
        <h1>{t(`contentTypes.${resource.key}`)}</h1>
        {can(resource, 'create', profile?.role) && (
          <Link className="button-cta" to={`/admin/${resource.path}/nouveau`}>
            {t('list.create')}
          </Link>
        )}
      </div>

      <form
        className="admin-filters"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          update({ q: query.trim().slice(0, 100) })
        }}
      >
        <div className="admin-field">
          <label htmlFor={searchId}>{t('list.search', { field: t(`fields.${resource.idField}`) })}</label>
          <input id={searchId} type="search" maxLength={100} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="admin-field">
          <label htmlFor={statusId}>{t('list.status')}</label>
          <select id={statusId} value={params.status} onChange={(e) => update({ status: e.target.value })}>
            <option value="">{t('list.allStatuses')}</option>
            {CONTENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`status.${status}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor={sortId}>{t('list.sort')}</label>
          <select
            id={sortId}
            value={sortValue}
            onChange={(e) => {
              const [sort = '', order = ''] = e.target.value.split(':')
              update({ sort, order })
            }}
          >
            <option value="">{t('list.defaultSort')}</option>
            {resource.sortable.flatMap((column) =>
              ['asc', 'desc'].map((order) => (
                <option key={`${column}:${order}`} value={`${column}:${order}`}>
                  {t(`sort.${column}`)} — {t(`sort.${order}`)}
                </option>
              )),
            )}
          </select>
        </div>
        <button type="submit" className="button-secondary">
          {t('list.apply')}
        </button>
      </form>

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
      {current.status === 'success' && rows.length === 0 && <p className="admin-alert">{t('list.empty')}</p>}
      {current.status === 'success' && rows.length > 0 && (
        <>
          <p className="admin-muted" role="status">
            {t('list.count', { count: meta?.total ?? rows.length })}
          </p>
          <div className="admin-table-wrap">
            <table className="admin-table admin-table--list">
              <thead>
                <tr>
                  <th scope="col">{t(`fields.${resource.idField}`)}</th>
                  <th scope="col">{t(`fields.${resource.labelField}`)}</th>
                  <th scope="col">{t('list.status')}</th>
                  <th scope="col">{t('list.languages')}</th>
                  <th scope="col">{t('list.updated')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => {
                  const label = displayLabel(resource, item, i18n.language === 'ht' ? 'ht' : 'fr')
                  const complete = completeLocales(resource, item)
                  return (
                    <tr key={item.id}>
                      <th scope="row">
                        <Link to={`/admin/${resource.path}/${encodeURIComponent(item.id)}`}>
                          {item[resource.idField] || t('list.noIdentifier')}
                        </Link>
                      </th>
                      <td lang={label?.locale}>{label?.text ?? '—'}</td>
                      <td>
                        <StatusBadge status={item.status} />
                        {item.scheduled && <span className="admin-muted"> {t('editor.scheduled')}</span>}
                      </td>
                      <td>
                        <ul className="admin-locales" aria-label={t('list.languages')}>
                          {CONTENT_LOCALES.map((locale) => {
                            const ok = complete.includes(locale)
                            return (
                              <li key={locale} className={ok ? 'is-complete' : 'is-missing'}>
                                {locale.toUpperCase()}
                                <span className="visually-hidden">
                                  {' '}
                                  {ok ? t('list.translated') : t('list.missing')}
                                </span>
                              </li>
                            )
                          })}
                        </ul>
                      </td>
                      <td>{formatAdminDate(item.updatedAt)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {meta?.totalPages > 1 && (
            <nav className="admin-pagination" aria-label={t('list.pagination')}>
              <button
                type="button"
                className="button-secondary"
                disabled={params.page <= 1}
                onClick={() => setSearchParams(toSearchParams({ ...params, page: params.page - 1 }))}
              >
                {t('list.previous')}
              </button>
              <span>{t('list.page', { page: params.page, total: meta.totalPages })}</span>
              <button
                type="button"
                className="button-secondary"
                disabled={params.page >= meta.totalPages}
                onClick={() => setSearchParams(toSearchParams({ ...params, page: params.page + 1 }))}
              >
                {t('list.next')}
              </button>
            </nav>
          )}
        </>
      )}
    </>
  )
}
