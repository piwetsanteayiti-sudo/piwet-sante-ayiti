import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { SaveFeedback } from '../../features/admin/content/TranslationEditor.jsx'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import { CONTACT_STATUSES, isUuid, NOTES_MAX, safeMailto } from '../../features/admin/manage/manage-logic.js'
import { MessageBadge, RequestState, RoleGate } from '../../features/admin/manage/ManageUi.jsx'
import { useAdminRequest } from '../../features/admin/manage/useAdminRequest.js'
import { deleteContactMessage, describeAdminError, fetchContactMessage, updateContactMessage } from '../../services/api/admin.js'

/**
 * Fiche d'un message de contact (Administrateur). Le message du visiteur est
 * affiché en texte brut (échappé par React, jamais interprété) et n'est
 * jamais modifiable ; seuls l'état et les notes internes changent (note 12).
 * Suppression : sur demande de la personne concernée (note 13).
 */
export default function MessageDetailPage() {
  const { id } = useParams()
  return (
    <RoleGate roles={['admin']}>
      <MessageDetail key={id} id={id} />
    </RoleGate>
  )
}

function MessageDetail({ id }) {
  const { t } = useTranslation()
  const valid = isUuid(id)
  const request = useAdminRequest(valid ? id : null, (signal) => fetchContactMessage(id, { signal }))
  const backLink = (
    <p>
      <Link to="/admin/messages">← {t('editor.back', { list: t('nav.messages') })}</Link>
    </p>
  )
  if (!valid || request.status === 'not-found') {
    return (
      <>
        <h1>{t('notFound.title')}</h1>
        {backLink}
      </>
    )
  }
  const message = request.data
  return (
    <>
      {backLink}
      <RequestState request={request}>
        {message && (
          <>
            <div className="admin-page-head">
              <h1>{t('manage.messageTitle', { reference: message.reference })}</h1>
              <MessageBadge status={message.status} />
            </div>
            <MessageView message={message} />
            <HandlingForm message={message} onSaved={request.replace} />
            <DeleteMessage message={message} />
          </>
        )}
      </RequestState>
    </>
  )
}

function MessageView({ message }) {
  const { t } = useTranslation()
  const titleId = useId()
  const mailto = safeMailto(message.email)
  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('manage.messageContent')}</h2>
      <dl className="admin-media-facts">
        <dt>{t('manage.sender')}</dt>
        <dd>{message.fullName}</dd>
        <dt>{t('manage.email')}</dt>
        <dd>{mailto ? <a href={mailto}>{message.email}</a> : message.email}</dd>
        <dt>{t('manage.organization')}</dt>
        <dd>{message.organization}</dd>
        <dt>{t('manage.subject')}</dt>
        <dd>{t(`manage.subjects.${message.subject}`, { defaultValue: message.subject })}</dd>
        <dt>{t('manage.language')}</dt>
        <dd>{t(`locales.${message.locale}`, { defaultValue: message.locale })}</dd>
        <dt>{t('manage.receivedAt')}</dt>
        <dd>{formatAdminDate(message.createdAt)}</dd>
        {message.handledAt && (
          <>
            <dt>{t('manage.handledAt')}</dt>
            <dd>{formatAdminDate(message.handledAt)}</dd>
          </>
        )}
      </dl>
      <h3>{t('manage.message')}</h3>
      <p className="admin-message-body">{message.message}</p>
    </section>
  )
}

function HandlingForm({ message, onSaved }) {
  const { t } = useTranslation()
  const titleId = useId()
  const statusId = useId()
  const notesId = useId()
  const [status, setStatus] = useState(message.status)
  const [notes, setNotes] = useState(message.internalNotes ?? '')
  const [state, setState] = useState({ status: 'idle' })

  const submit = async (event) => {
    event.preventDefault()
    const body = {}
    if (status !== message.status) body.status = status
    const nextNotes = notes.trim() ? notes : null
    if (nextNotes !== (message.internalNotes ?? null)) body.internalNotes = nextNotes
    if (notes.length > NOTES_MAX) return setState({ status: 'invalid' })
    if (Object.keys(body).length === 0) return setState({ status: 'unchanged' })
    setState({ status: 'saving' })
    try {
      const saved = await updateContactMessage(message.id, body)
      setState({ status: 'saved' })
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('manage.handling')}</h2>
      <form onSubmit={submit} noValidate className="admin-form-grid">
        <div className="admin-field">
          <label htmlFor={statusId}>{t('list.status')}</label>
          <select id={statusId} value={status} onChange={(e) => setStatus(e.target.value)}>
            {CONTACT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`manage.messageStatus.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor={notesId}>{t('manage.internalNotes')}</label>
          <textarea
            id={notesId}
            rows={4}
            maxLength={NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            aria-describedby={`${notesId}-hint`}
          />
          <p id={`${notesId}-hint`} className="admin-field__hint">
            {t('manage.hints.notes', { max: NOTES_MAX })}
          </p>
        </div>
        <SaveFeedback state={state} />
        <div>
          <button type="submit" className="button-cta" disabled={state.status === 'saving'}>
            {t('editor.save')}
          </button>
        </div>
      </form>
    </section>
  )
}

function DeleteMessage({ message }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const titleId = useId()
  const [confirming, setConfirming] = useState(false)
  const [state, setState] = useState({ status: 'idle' })

  const remove = async () => {
    setState({ status: 'saving' })
    try {
      await deleteContactMessage(message.id)
      navigate('/admin/messages', { replace: true })
    } catch (error) {
      setConfirming(false)
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('manage.deleteMessageTitle')}</h2>
      <p className="admin-muted">{t('manage.deleteMessageWarning')}</p>
      {confirming ? (
        <div className="admin-actions" role="group" aria-label={t('manage.deleteMessageConfirm')}>
          <p>{t('manage.deleteMessageConfirm')}</p>
          <button type="button" className="button-cta" disabled={state.status === 'saving'} onClick={remove}>
            {t('media.deleteYes')}
          </button>
          <button type="button" className="button-secondary" onClick={() => setConfirming(false)}>
            {t('media.deleteNo')}
          </button>
        </div>
      ) : (
        <button type="button" className="button-secondary" onClick={() => setConfirming(true)}>
          {t('manage.deleteMessage')}
        </button>
      )}
      <SaveFeedback state={state} />
    </section>
  )
}
