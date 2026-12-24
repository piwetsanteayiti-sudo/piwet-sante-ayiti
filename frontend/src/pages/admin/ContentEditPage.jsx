import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { ContentField } from '../../features/admin/content/ContentField.jsx'
import { ContentTabs, StatusBadge } from '../../features/admin/content/ContentTabs.jsx'
import { SaveFeedback, TranslationEditor } from '../../features/admin/content/TranslationEditor.jsx'
import { basePayload, formErrors, initialForm } from '../../features/admin/content/fields.js'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import { allowedStatusTargets, can, displayLabel } from '../../features/admin/content/resources.js'
import { useRouteResource } from '../../features/admin/content/useRouteResource.js'
import { useAdminSession } from '../../features/admin/useAdminSession.js'
import {
  createAdminContent,
  describeAdminError,
  fetchAdminContent,
  fetchAdminOverview,
  listAdminContent,
  setAdminContentStatus,
  updateAdminContent,
} from '../../services/api/admin.js'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Éditeur d'un contenu : champs non traduits, statut (brouillon → révision →
 * publié → archivé, selon le rôle) et traductions par langue avec aperçu.
 * Création : /admin/<contenu>/nouveau. Les boutons suivent la matrice
 * (confort) ; l'API refuse toute action non permise (403).
 */
export default function ContentEditPage() {
  const resource = useRouteResource('admin-edit-')
  const { id } = useParams()
  if (!resource) return null
  const creating = resource.mode !== 'single' && id === 'nouveau'
  return <ContentEditor key={`${resource.key}-${id ?? ''}`} resource={resource} id={id} creating={creating} />
}

function ContentEditor({ resource, id, creating }) {
  const { t, i18n } = useTranslation()
  const { profile } = useAdminSession()
  const role = profile?.role
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(() => ({ status: creating ? 'ready' : 'loading', item: null }))
  const validId = resource.mode === 'single' || creating || UUID_PATTERN.test(id ?? '')

  useEffect(() => {
    if (creating || !validId) return undefined
    const controller = new AbortController()
    fetchAdminContent(resource, id, { signal: controller.signal }).then(
      (item) => !controller.signal.aborted && setState({ status: 'ready', item }),
      (error) =>
        !controller.signal.aborted &&
        setState({ status: error?.response?.status === 404 ? 'not-found' : 'error', item: null }),
    )
    return () => controller.abort()
  }, [resource, id, creating, validId, attempt])

  const backLink = resource.mode !== 'single' && (
    <p>
      <Link to={`/admin/${resource.path}`}>← {t('editor.back', { list: t(`contentTypes.${resource.key}`) })}</Link>
    </p>
  )

  if (!validId || state.status === 'not-found') {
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
  if (creating && !can(resource, 'create', role)) {
    return (
      <>
        <h1>{t('errors.forbidden')}</h1>
        {backLink}
      </>
    )
  }

  const item = state.item
  const label = item && displayLabel(resource, item, i18n.language === 'ht' ? 'ht' : 'fr')
  const onSaved = (saved) => setState({ status: 'ready', item: saved })

  return (
    <>
      <ContentTabs resource={resource} />
      {backLink}
      <div className="admin-page-head">
        <h1>
          {creating
            ? t('editor.createTitle', { type: t(`contentTypes.${resource.key}`) })
            : label?.text || item?.[resource.idField] || t(`contentTypes.${resource.key}`)}
        </h1>
        {item && <StatusBadge status={item.status} />}
      </div>
      {item && (
        <p className="admin-muted">
          {t(`fields.${resource.idField}`)} : <code>{item[resource.idField] ?? '—'}</code> · {t('list.updated')} :{' '}
          {formatAdminDate(item.updatedAt)}
          {!resource.noPublishedAt && item.publishedAt && (
            <>
              {' '}
              · {t('editor.publishedAt')} : {formatAdminDate(item.publishedAt)}
            </>
          )}
          {item.scheduled && <> · {t('editor.scheduled')}</>}
        </p>
      )}

      <BaseForm resource={resource} item={item} role={role} creating={creating} onSaved={onSaved} />
      {item && <StatusActions resource={resource} item={item} role={role} onSaved={onSaved} />}
      {item && <TranslationEditor resource={resource} item={item} role={role} onSaved={onSaved} />}
      {creating && <p className="admin-muted">{t('editor.translationsAfterCreate')}</p>}
    </>
  )
}

/** Options du champ parent : gouvernance (autres organes) ou navigation (entrées de premier niveau). */
function useParentOptions(resource, item) {
  const needsParent = resource.fields.some((field) => field.type === 'parent')
  const [options, setOptions] = useState([])
  useEffect(() => {
    if (!needsParent) return undefined
    const controller = new AbortController()
    const load =
      resource.mode === 'overview'
        ? fetchAdminOverview(resource, { signal: controller.signal }).then((data) => data?.[resource.overviewKey] ?? [])
        : listAdminContent(resource, { page: 1, limit: 50 }, { signal: controller.signal }).then((data) =>
            (data?.data ?? []).filter((entry) => !entry.parentId),
          )
    load.then(
      (entries) => {
        if (controller.signal.aborted) return
        setOptions(
          entries
            .filter((entry) => entry.id !== item?.id && entry.status !== 'archived')
            .map((entry) => ({
              value: entry.id,
              label: `${entry[resource.idField] ?? '—'}${displayLabel(resource, entry, 'fr') ? ` — ${displayLabel(resource, entry, 'fr').text}` : ''}`,
            })),
        )
      },
      () => {},
    )
    return () => controller.abort()
  }, [needsParent, resource, item?.id])
  return options
}

function BaseForm({ resource, item, role, creating, onSaved }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const titleId = useId()
  const fields = resource.fields
  const editable = creating ? can(resource, 'create', role) : can(resource, 'edit', role)
  const [form, setForm] = useState(() => initialForm(fields, item))
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ status: 'idle' })
  const parentOptions = useParentOptions(resource, item)

  const submit = async (event) => {
    event.preventDefault()
    const found = formErrors(fields, form)
    setErrors(found)
    if (Object.keys(found).length) return setState({ status: 'invalid' })
    const body = basePayload(fields, form, creating ? null : item)
    if (!creating && Object.keys(body).length === 0) return setState({ status: 'unchanged' })
    setState({ status: 'saving' })
    try {
      if (creating) {
        const created = await createAdminContent(resource, body)
        navigate(`/admin/${resource.path}/${encodeURIComponent(created.id)}`, { replace: true })
        return
      }
      const saved = await updateAdminContent(resource, item.id, body)
      setState({ status: 'saved' })
      setForm(initialForm(fields, saved))
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('editor.general')}</h2>
      <form onSubmit={submit} noValidate className="admin-form-grid">
        {fields.map((field) => (
          <ContentField
            key={field.name}
            field={field}
            value={form[field.name]}
            error={errors[field.name]}
            disabled={!editable || (!creating && field.createOnly)}
            parentOptions={parentOptions}
            onChange={(value) => setForm((current) => ({ ...current, [field.name]: value }))}
          />
        ))}
        <SaveFeedback state={state} />
        {editable && (
          <div>
            <button type="submit" className="button-cta" disabled={state.status === 'saving'}>
              {creating ? t('editor.create') : t('editor.save')}
            </button>
          </div>
        )}
      </form>
    </section>
  )
}

/** Datetime-local (heure du navigateur) → ISO 8601 en UTC, ou null. */
function toIsoDateTime(local) {
  if (!local) return null
  const time = Date.parse(local)
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}

function StatusActions({ resource, item, role, onSaved }) {
  const { t } = useTranslation()
  const titleId = useId()
  const dateId = useId()
  const targets = allowedStatusTargets(resource, item.status, role)
  // Contenu programmé (ANO-05) : l'Administrateur peut changer la date ou
  // publier tout de suite (matrice, note 4 ; l'API journalise news.reschedule).
  const reschedulable = Boolean(resource.schedulable && item.scheduled && can(resource, 'publish', role))
  const [publishAt, setPublishAt] = useState('')
  const [state, setState] = useState({ status: 'idle' })

  const reschedule = async (iso) => {
    setState({ status: 'saving' })
    try {
      const saved = await setAdminContentStatus(resource, item.id, 'published', iso)
      setState({ status: 'saved' })
      setPublishAt('')
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  const change = async (target) => {
    setState({ status: 'saving' })
    try {
      const date = resource.schedulable && target === 'published' ? toIsoDateTime(publishAt) : null
      const saved = await setAdminContentStatus(resource, resource.mode === 'single' ? null : item.id, target, date)
      setState({ status: 'saved' })
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('editor.statusTitle')}</h2>
      <p>
        {t('editor.currentStatus')} <StatusBadge status={item.status} />
      </p>
      {reschedulable && (
        <div className="admin-schedule">
          <div className="admin-field">
            <label htmlFor={dateId}>{t('schedule.newDate')}</label>
            <input id={dateId} type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
            <p className="admin-field__hint">{t('schedule.hint')}</p>
          </div>
          <div className="admin-actions">
            <button
              type="button"
              className="button-secondary"
              disabled={state.status === 'saving' || !toIsoDateTime(publishAt)}
              onClick={() => reschedule(toIsoDateTime(publishAt))}
            >
              {t('schedule.reschedule')}
            </button>
            <button
              type="button"
              className="button-cta"
              disabled={state.status === 'saving'}
              onClick={() => reschedule(new Date().toISOString())}
            >
              {t('schedule.publishNow')}
            </button>
          </div>
        </div>
      )}
      {targets.length === 0 ? (
        <p className="admin-muted">{t('editor.noStatusAction')}</p>
      ) : (
        <>
          {resource.schedulable && targets.includes('published') && !reschedulable && (
            <div className="admin-field">
              <label htmlFor={dateId}>{t('editor.publishAt')}</label>
              <input id={dateId} type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
              <p className="admin-field__hint">{t('hints.publishAt')}</p>
            </div>
          )}
          <div className="admin-actions">
            {targets.map((target) => (
              <button
                key={target}
                type="button"
                className={target === 'published' ? 'button-cta' : 'button-secondary'}
                disabled={state.status === 'saving'}
                onClick={() => change(target)}
              >
                {t(`statusActions.${target}`)}
              </button>
            ))}
          </div>
        </>
      )}
      <SaveFeedback state={state} />
    </section>
  )
}
