import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import { canMedia, formatBytes, MEDIA_KINDS, MEDIA_PAGE_SIZE, readMediaParams } from '../../features/admin/media/media-logic.js'
import { MediaThumb } from '../../features/admin/media/MediaThumb.jsx'
import { MediaUploadForm } from '../../features/admin/media/MediaUploadForm.jsx'
import { useAdminSession } from '../../features/admin/useAdminSession.js'
import { listAdminMedia } from '../../services/api/admin.js'

/**
 * Médias (/admin/medias) : grille paginée, filtre image ou PDF, nombre
 * d'utilisations, dépôt (Éditeur, Administrateur). Page et catégorie sont
 * lues dans l'URL et ramenées aux valeurs permises.
 */
export default function MediaListPage() {
  const { t, i18n } = useTranslation()
  const { profile } = useAdminSession()
  const filterId = useId()
  const uploadTitleId = useId()
  const [searchParams, setSearchParams] = useSearchParams()
  const { page, kind } = readMediaParams(searchParams)
  const [attempt, setAttempt] = useState(0)
  // Réponse de la dernière requête ; « chargement » tant qu'elle ne correspond pas aux paramètres.
  const requestKey = `${page}|${kind ?? ''}|${attempt}`
  const [result, setResult] = useState({ key: null, status: 'loading', data: [], meta: null })
  const state = result.key === requestKey ? result : { status: 'loading', data: [], meta: null }

  useEffect(() => {
    const controller = new AbortController()
    listAdminMedia({ page, limit: MEDIA_PAGE_SIZE, ...(kind ? { kind } : {}) }, { signal: controller.signal }).then(
      (data) =>
        !controller.signal.aborted &&
        setResult({ key: requestKey, status: 'ready', data: data?.data ?? [], meta: data?.meta ?? null }),
      () => !controller.signal.aborted && setResult({ key: requestKey, status: 'error', data: [], meta: null }),
    )
    return () => controller.abort()
  }, [page, kind, requestKey])

  const go = (next) => {
    const params = new URLSearchParams()
    if (next.kind) params.set('kind', next.kind)
    if (next.page > 1) params.set('page', String(next.page))
    setSearchParams(params)
  }

  const onUploaded = () => {
    if (page === 1 && !kind) setAttempt((n) => n + 1)
    else go({ page: 1, kind: null })
  }

  const totalPages = state.meta?.totalPages ?? 1

  return (
    <>
      <div className="admin-page-head">
        <h1>{t('nav.media')}</h1>
      </div>
      <p className="admin-muted">{t('media.intro')}</p>

      {canMedia('upload', profile?.role) && (
        <section className="admin-card" aria-labelledby={uploadTitleId}>
          <h2 id={uploadTitleId}>{t('media.uploadTitle')}</h2>
          <MediaUploadForm onUploaded={onUploaded} />
        </section>
      )}

      <div className="admin-filters">
        <div className="admin-field">
          <label htmlFor={filterId}>{t('media.kind')}</label>
          <select id={filterId} value={kind ?? ''} onChange={(e) => go({ page: 1, kind: e.target.value || null })}>
            <option value="">{t('media.kinds.all')}</option>
            {MEDIA_KINDS.map((value) => (
              <option key={value} value={value}>
                {t(`media.kinds.${value}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.status === 'loading' && (
        <p className="admin-muted" role="status">
          {t('dashboard.loading')}
        </p>
      )}
      {state.status === 'error' && (
        <div className="admin-alert admin-alert--error" role="alert">
          <p>{t('dashboard.error')}</p>
          <button type="button" className="button-secondary" onClick={() => setAttempt((n) => n + 1)}>
            {t('dashboard.retry')}
          </button>
        </div>
      )}
      {state.status === 'ready' && (
        <>
          <p className="admin-muted" role="status">
            {t('list.count', { count: state.meta?.total ?? state.data.length })}
          </p>
          {state.data.length === 0 ? (
            <p className="admin-muted">{t('media.empty')}</p>
          ) : (
            <ul className="admin-media-grid">
              {state.data.map((media) => (
                <li key={media.id} className="admin-media-card">
                  <MediaThumb media={media} />
                  <Link className="admin-media-card__name" to={`/admin/medias/${media.id}`}>
                    {media.originalName ?? t('media.unnamed')}
                  </Link>
                  <span className="admin-muted">
                    {media.mimeType} · {formatBytes(media.sizeBytes, i18n.language)}
                  </span>
                  <span className="admin-muted">
                    {media.usageCount > 0 ? t('media.usedBy', { count: media.usageCount }) : t('media.unused')} ·{' '}
                    {t(media.url ? 'media.public' : 'media.private')}
                  </span>
                  <span className="admin-muted">{formatAdminDate(media.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
          {totalPages > 1 && (
            <nav className="admin-pagination" aria-label={t('list.pagination')}>
              <button type="button" className="button-secondary" disabled={page <= 1} onClick={() => go({ page: page - 1, kind })}>
                {t('list.previous')}
              </button>
              <span>{t('list.page', { page, total: totalPages })}</span>
              <button
                type="button"
                className="button-secondary"
                disabled={page >= totalPages}
                onClick={() => go({ page: page + 1, kind })}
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
