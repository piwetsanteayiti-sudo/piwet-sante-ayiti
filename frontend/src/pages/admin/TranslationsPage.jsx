import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { StatusBadge } from '../../features/admin/content/ContentTabs.jsx'
import { GAP_RESOURCES, gapLink, MANAGE_PAGE_SIZE, readGapParams, toSearch } from '../../features/admin/manage/manage-logic.js'
import { Pager, RequestState } from '../../features/admin/manage/ManageUi.jsx'
import { useAdminRequest } from '../../features/admin/manage/useAdminRequest.js'
import { listTranslationGaps } from '../../services/api/admin.js'

/**
 * Traductions manquantes (/admin/traductions) : tous les rôles. Contenus non
 * archivés auxquels il manque au moins une langue, avec un lien vers leur
 * éditeur.
 */
export default function TranslationsPage() {
  const { t } = useTranslation()
  const resourceId = useId()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = readGapParams(searchParams)
  const request = useAdminRequest(`${params.page}|${params.resource}`, (signal) =>
    listTranslationGaps({ page: params.page, limit: MANAGE_PAGE_SIZE, ...(params.resource ? { resource: params.resource } : {}) }, { signal }),
  )
  const rows = request.data?.data ?? []
  const go = (changes) => setSearchParams(toSearch({ ...params, page: 1, ...changes }))

  return (
    <>
      <h1>{t('nav.translations')}</h1>
      <p className="admin-muted">{t('manage.translationsIntro')}</p>
      <div className="admin-filters">
        <div className="admin-field">
          <label htmlFor={resourceId}>{t('manage.resource')}</label>
          <select id={resourceId} value={params.resource} onChange={(e) => go({ resource: e.target.value })}>
            <option value="">{t('manage.allResources')}</option>
            {Object.keys(GAP_RESOURCES).map((resource) => (
              <option key={resource} value={resource}>
                {t(`resources.${resource}`)}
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
          <p className="admin-muted">{t('dashboard.translationsNone')}</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table--list">
              <thead>
                <tr>
                  <th scope="col">{t('manage.resource')}</th>
                  <th scope="col">{t('manage.content')}</th>
                  <th scope="col">{t('list.status')}</th>
                  <th scope="col">{t('manage.missingLocales')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((gap) => {
                  const link = gapLink(gap)
                  const label = gap.ref ?? t(`resources.${gap.resource}`, { defaultValue: gap.resource })
                  return (
                    <tr key={`${gap.resource}-${gap.id}`}>
                      <td>{t(`resources.${gap.resource}`, { defaultValue: gap.resource })}</td>
                      <th scope="row">{link ? <Link to={link}>{label}</Link> : label}</th>
                      <td>
                        <StatusBadge status={gap.status} />
                      </td>
                      <td>
                        <ul className="admin-locales" aria-label={t('manage.missingLocales')}>
                          {(gap.missing ?? []).map((locale) => (
                            <li key={locale} className="is-missing">
                              {t(`locales.${locale}`, { defaultValue: locale })}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={params.page} totalPages={request.data?.meta?.totalPages} onPage={(page) => go({ page })} />
      </RequestState>
    </>
  )
}
