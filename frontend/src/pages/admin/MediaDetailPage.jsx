import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { StatusBadge } from '../../features/admin/content/ContentTabs.jsx'
import { SaveFeedback } from '../../features/admin/content/TranslationEditor.jsx'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import { ALT_TEXT_MAX, canMedia, formatBytes, mediaKind, safeMediaUrl, usageLink } from '../../features/admin/media/media-logic.js'
import { MediaThumb } from '../../features/admin/media/MediaThumb.jsx'
import { useAdminSession } from '../../features/admin/useAdminSession.js'
import { deleteAdminMedia, describeMediaError, fetchAdminMedia, updateAdminMediaAlt } from '../../services/api/admin.js'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Libellé du type de contenu d'une utilisation (clés contentTypes.*). */
const USAGE_TYPES = { publications: 'publications', news: 'news', expertise: 'expertise', founder: 'founder' }

/**
 * Fiche d'un média (/admin/medias/:id) : aperçu (URL de 5 minutes si le
 * fichier est privé), informations, texte alternatif (Éditeur,
 * Administrateur), contenus qui l'utilisent, suppression (Administrateur,
 * seulement si aucun contenu ne l'utilise ; l'API refuse sinon, 409).
 */
export default function MediaDetailPage() {
  const { id } = useParams()
  return <MediaDetail key={id} id={id} />
}

function MediaDetail({ id }) {
  const { t, i18n } = useTranslation()
  const { profile } = useAdminSession()
  const role = profile?.role
  const validId = UUID_PATTERN.test(id ?? '')
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ status: validId ? 'loading' : 'not-found', media: null })

  useEffect(() => {
    if (!validId) return undefined
    const controller = new AbortController()
    fetchAdminMedia(id, { signal: controller.signal }).then(
      (media) => !controller.signal.aborted && setState({ status: 'ready', media }),
      (error) =>
        !controller.signal.aborted &&
        setState({ status: error?.response?.status === 404 ? 'not-found' : 'error', media: null }),
    )
    return () => controller.abort()
  }, [id, validId, attempt])

  const backLink = (
    <p>
      <Link to="/admin/medias">← {t('editor.back', { list: t('nav.media') })}</Link>
    </p>
  )

  if (state.status === 'not-found') {
    return (
      <>
        <h1>{t('notFound.title')}</h1>
        {backLink}
      </>
    )
  }
  if (state.status === 'loading') {
    return (
      <p className="admin-muted" role="status">
        {t('dashboard.loading')}
      </p>
    )
  }
  if (state.status === 'error') {
    return (
      <div className="admin-alert admin-alert--error" role="alert">
        <p>{t('dashboard.error')}</p>
        <button type="button" className="button-secondary" onClick={() => setAttempt((n) => n + 1)}>
          {t('dashboard.retry')}
        </button>
      </div>
    )
  }

  const media = state.media
  const kind = mediaKind(media.mimeType)
  const fileUrl = safeMediaUrl(media.previewUrl)
  const usages = Array.isArray(media.usages) ? media.usages : []

  return (
    <>
      {backLink}
      <div className="admin-page-head">
        <h1>{media.originalName ?? t('media.unnamed')}</h1>
      </div>

      <div className="admin-media-detail">
        <div>
          <MediaThumb media={media} large />
          {fileUrl && (
            <p>
              <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                {t(kind === 'pdf' ? 'media.openPdf' : 'media.openImage')}
              </a>
            </p>
          )}
          {!media.url && <p className="admin-field__hint">{t('media.hints.signed')}</p>}
        </div>
        <dl className="admin-media-facts">
          <dt>{t('media.type')}</dt>
          <dd>{media.mimeType}</dd>
          <dt>{t('media.size')}</dt>
          <dd>{formatBytes(media.sizeBytes, i18n.language)}</dd>
          <dt>{t('media.visibility')}</dt>
          <dd>{t(media.url ? 'media.public' : 'media.private')}</dd>
          <dt>{t('media.createdAt')}</dt>
          <dd>{formatAdminDate(media.createdAt)}</dd>
          <dt>{t('list.updated')}</dt>
          <dd>{formatAdminDate(media.updatedAt)}</dd>
        </dl>
      </div>

      {kind === 'image' && (
        <AltTextForm
          media={media}
          editable={canMedia('edit', role)}
          onSaved={(saved) => setState({ status: 'ready', media: { ...media, ...saved, previewUrl: media.previewUrl, usages } })}
        />
      )}
      <Usages usages={usages} />
      {canMedia('delete', role) && <DeleteMedia media={media} inUse={usages.length > 0} />}
    </>
  )
}

function AltTextForm({ media, editable, onSaved }) {
  const { t } = useTranslation()
  const titleId = useId()
  const inputId = useId()
  const [value, setValue] = useState(media.altText ?? '')
  const [state, setState] = useState({ status: 'idle' })

  const submit = async (event) => {
    event.preventDefault()
    const next = value.trim() || null
    if (next === (media.altText ?? null)) return setState({ status: 'unchanged' })
    setState({ status: 'saving' })
    try {
      const saved = await updateAdminMediaAlt(media.id, next)
      setValue(saved.altText ?? '')
      setState({ status: 'saved' })
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeMediaError(error) })
    }
  }

  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('media.altTitle')}</h2>
      <form onSubmit={submit} noValidate>
        <div className="admin-field">
          <label htmlFor={inputId}>{t('media.altText')}</label>
          <input
            id={inputId}
            type="text"
            maxLength={ALT_TEXT_MAX}
            value={value}
            disabled={!editable}
            onChange={(e) => setValue(e.target.value)}
            aria-describedby={`${inputId}-hint`}
          />
          <p id={`${inputId}-hint`} className="admin-field__hint">
            {t('media.hints.altText', { max: ALT_TEXT_MAX })}
          </p>
        </div>
        <SaveFeedback state={state} />
        {editable && (
          <div>
            <button type="submit" className="button-cta" disabled={state.status === 'saving'}>
              {t('editor.save')}
            </button>
          </div>
        )}
      </form>
    </section>
  )
}

function Usages({ usages }) {
  const { t } = useTranslation()
  const titleId = useId()
  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('media.usagesTitle')}</h2>
      {usages.length === 0 ? (
        <p className="admin-muted">{t('media.noUsage')}</p>
      ) : (
        <div className="admin-table-wrap">
        <table className="admin-table admin-table--list">
          <thead>
            <tr>
              <th scope="col">{t('media.usageType')}</th>
              <th scope="col">{t('media.usageField')}</th>
              <th scope="col">{t('fields.slug')}</th>
              <th scope="col">{t('list.status')}</th>
            </tr>
          </thead>
          <tbody>
            {usages.map((usage) => {
              const link = usageLink(usage)
              const label = usage.ref ?? t(`contentTypes.${USAGE_TYPES[usage.resource] ?? 'founder'}`)
              return (
                <tr key={`${usage.resource}-${usage.field}-${usage.id}`}>
                  <td>{USAGE_TYPES[usage.resource] ? t(`contentTypes.${USAGE_TYPES[usage.resource]}`) : usage.resource}</td>
                  <td>{t(`media.fields.${usage.field}`, { defaultValue: usage.field })}</td>
                  <td>{link ? <Link to={link}>{label}</Link> : label}</td>
                  <td>
                    <StatusBadge status={usage.status} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      )}
    </section>
  )
}

function DeleteMedia({ media, inUse }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const titleId = useId()
  const [confirming, setConfirming] = useState(false)
  const [state, setState] = useState({ status: 'idle' })

  const remove = async () => {
    setState({ status: 'saving' })
    try {
      await deleteAdminMedia(media.id)
      navigate('/admin/medias', { replace: true })
    } catch (error) {
      setConfirming(false)
      setState({ status: 'error', ...describeMediaError(error) })
    }
  }

  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('media.deleteTitle')}</h2>
      {inUse ? (
        <p className="admin-muted">{t('media.deleteInUse')}</p>
      ) : confirming ? (
        <div className="admin-actions" role="group" aria-label={t('media.deleteConfirm')}>
          <p>{t('media.deleteConfirm')}</p>
          <button type="button" className="button-cta" disabled={state.status === 'saving'} onClick={remove}>
            {t('media.deleteYes')}
          </button>
          <button type="button" className="button-secondary" onClick={() => setConfirming(false)}>
            {t('media.deleteNo')}
          </button>
        </div>
      ) : (
        <button type="button" className="button-secondary" onClick={() => setConfirming(true)}>
          {t('media.delete')}
        </button>
      )}
      <SaveFeedback state={state} />
    </section>
  )
}
