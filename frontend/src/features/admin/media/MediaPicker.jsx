import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { fetchAdminMedia, listAdminMedia } from '../../../services/api/admin.js'
import { useAdminSession } from '../useAdminSession.js'
import { canMedia, formatBytes, MEDIA_PAGE_SIZE } from './media-logic.js'
import { MediaThumb } from './MediaThumb.jsx'
import { MediaUploadForm } from './MediaUploadForm.jsx'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Sélecteur d'un média dans un éditeur (couverture, PDF) : valeur = id du
 * média ou chaîne vide. La fenêtre de choix liste les médias de la
 * catégorie et permet un dépôt rapide (Éditeur, Administrateur).
 */
export function MediaPicker({ labelledBy, kind, value, onChange, disabled, describedBy, invalid }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  // Fiche du média choisi ; « chargement » tant qu'elle ne correspond pas à la valeur.
  const [loaded, setLoaded] = useState({ id: null, status: 'idle', media: null })
  const triggerRef = useRef(null)
  const selected = UUID_PATTERN.test(value ?? '') ? value : null
  const current = loaded.id === selected ? loaded : { status: 'loading', media: null }

  useEffect(() => {
    if (!selected || loaded.id === selected) return undefined
    const controller = new AbortController()
    fetchAdminMedia(selected, { signal: controller.signal }).then(
      (media) => !controller.signal.aborted && setLoaded({ id: selected, status: 'ready', media }),
      () => !controller.signal.aborted && setLoaded({ id: selected, status: 'missing', media: null }),
    )
    return () => controller.abort()
  }, [selected, loaded.id])

  const close = () => {
    setOpen(false)
    triggerRef.current?.focus()
  }

  const pick = (media) => {
    setLoaded({ id: media.id, status: 'ready', media })
    onChange(media.id)
    close()
  }

  return (
    <div className="admin-media-picker" role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      <div className="admin-media-picker__current" aria-live="polite">
        {!selected && <span className="admin-muted">{t('media.picker.none')}</span>}
        {selected && current.status === 'loading' && <span className="admin-muted">{t('dashboard.loading')}</span>}
        {selected && current.status === 'missing' && <span className="admin-field__error">{t('media.picker.missing')}</span>}
        {selected && current.status === 'ready' && current.media && (
          <>
            <MediaThumb media={current.media} />
            <span>
              <strong>{current.media.originalName ?? t('media.unnamed')}</strong>
              <br />
              <span className="admin-muted">
                {current.media.mimeType} · {formatBytes(current.media.sizeBytes, i18n.language)}
              </span>
            </span>
          </>
        )}
      </div>
      {!disabled && (
        <div className="admin-actions">
          <button
            ref={triggerRef}
            type="button"
            className="button-secondary"
            aria-invalid={invalid || undefined}
            onClick={() => setOpen(true)}
          >
            {t(selected ? 'media.picker.change' : 'media.picker.choose')}
          </button>
          {selected && (
            <button type="button" className="button-secondary" onClick={() => onChange('')}>
              {t('media.picker.remove')}
            </button>
          )}
        </div>
      )}
      {/* Hors du formulaire de l'éditeur : pas de formulaire imbriqué. */}
      {open && createPortal(
          <MediaDialog kind={kind} selected={selected} onPick={pick} onClose={close} />,
          // Dans la coquille de l'administration, pour en garder les styles.
          document.querySelector('.admin-shell') ?? document.body,
        )}
    </div>
  )
}

function MediaDialog({ kind, selected, onPick, onClose }) {
  const { t, i18n } = useTranslation()
  const { profile } = useAdminSession()
  const titleId = useId()
  const dialogRef = useRef(null)
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ status: 'loading', data: [], meta: null })

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    listAdminMedia({ page, limit: MEDIA_PAGE_SIZE, kind }, { signal: controller.signal }).then(
      (result) => !controller.signal.aborted && setState({ status: 'ready', data: result?.data ?? [], meta: result?.meta ?? null }),
      () => !controller.signal.aborted && setState({ status: 'error', data: [], meta: null }),
    )
    return () => controller.abort()
  }, [kind, page, attempt])

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
    }
  }

  const totalPages = state.meta?.totalPages ?? 1

  return (
    <div className="admin-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="admin-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className="admin-page-head">
          <h2 id={titleId}>{t(kind === 'pdf' ? 'media.picker.titlePdf' : 'media.picker.titleImage')}</h2>
          <button type="button" className="button-secondary" onClick={onClose}>
            {t('media.picker.close')}
          </button>
        </div>
        {canMedia('upload', profile?.role) && (
          <details className="admin-media-picker__upload">
            <summary>{t('media.picker.uploadNew')}</summary>
            <MediaUploadForm kind={kind} onUploaded={onPick} />
          </details>
        )}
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
        {state.status === 'ready' && state.data.length === 0 && <p className="admin-muted">{t('media.empty')}</p>}
        {state.status === 'ready' && state.data.length > 0 && (
          <ul className="admin-media-grid">
            {state.data.map((media) => (
              <li key={media.id} className="admin-media-card">
                <MediaThumb media={media} />
                <span className="admin-media-card__name">{media.originalName ?? t('media.unnamed')}</span>
                <span className="admin-muted">{formatBytes(media.sizeBytes, i18n.language)}</span>
                <button
                  type="button"
                  className={media.id === selected ? 'button-cta' : 'button-secondary'}
                  aria-pressed={media.id === selected}
                  onClick={() => onPick(media)}
                >
                  {t('media.picker.select')}
                  <span className="visually-hidden"> : {media.originalName ?? t('media.unnamed')}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {totalPages > 1 && (
          <nav className="admin-pagination" aria-label={t('list.pagination')}>
            <button type="button" className="button-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              {t('list.previous')}
            </button>
            <span>{t('list.page', { page, total: totalPages })}</span>
            <button type="button" className="button-secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              {t('list.next')}
            </button>
          </nav>
        )}
      </div>
    </div>
  )
}
