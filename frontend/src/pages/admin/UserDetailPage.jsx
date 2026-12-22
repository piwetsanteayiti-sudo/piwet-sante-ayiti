import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { SaveFeedback } from '../../features/admin/content/TranslationEditor.jsx'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import { ADMIN_ROLES, DISPLAY_NAME_MAX, isUuid, userPayload } from '../../features/admin/manage/manage-logic.js'
import { RequestState, RoleGate } from '../../features/admin/manage/ManageUi.jsx'
import { useAdminRequest } from '../../features/admin/manage/useAdminRequest.js'
import { describeAdminError, fetchAdminUser, updateAdminUser } from '../../services/api/admin.js'

/**
 * Fiche d'un compte (Administrateur) : rôle, activation, nom d'affichage.
 * Son propre rôle et son activation ne se modifient pas (l'API refuse aussi,
 * 403) ; le dernier Administrateur actif est protégé par l'API (409).
 * Pas de suppression (note 19) : désactiver le compte.
 */
export default function UserDetailPage() {
  const { id } = useParams()
  return (
    <RoleGate roles={['admin']}>
      <UserDetail key={id} id={id} />
    </RoleGate>
  )
}

function UserDetail({ id }) {
  const { t } = useTranslation()
  const valid = isUuid(id)
  const request = useAdminRequest(valid ? id : null, (signal) => fetchAdminUser(id, { signal }))
  const backLink = (
    <p>
      <Link to="/admin/utilisateurs">← {t('editor.back', { list: t('nav.users') })}</Link>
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
  const user = request.data
  return (
    <>
      {backLink}
      <RequestState request={request}>
        {user && (
          <>
            <h1>{user.displayName ?? user.email ?? t('manage.noEmail')}</h1>
            <dl className="admin-media-facts">
              <dt>{t('manage.email')}</dt>
              <dd>{user.email ?? t('manage.noEmail')}</dd>
              <dt>{t('account.mfa')}</dt>
              <dd>{t(user.mfaEnabled ? 'account.mfaOn' : 'account.mfaOff')}</dd>
              <dt>{t('manage.lastSignIn')}</dt>
              <dd>{user.lastSignInAt ? formatAdminDate(user.lastSignInAt) : t('manage.never')}</dd>
              <dt>{t('manage.createdAt')}</dt>
              <dd>{formatAdminDate(user.createdAt)}</dd>
            </dl>
            <UserForm user={user} onSaved={request.replace} />
          </>
        )}
      </RequestState>
    </>
  )
}

function UserForm({ user, onSaved }) {
  const { t } = useTranslation()
  const id = useId()
  const [form, setForm] = useState({ role: user.role, isActive: user.isActive, displayName: user.displayName ?? '' })
  const [confirmDeactivate, setConfirmDeactivate] = useState(false)
  const [state, setState] = useState({ status: 'idle' })

  const save = async () => {
    const body = userPayload(form, user)
    if (Object.keys(body).length === 0) return setState({ status: 'unchanged' })
    if (form.displayName.trim().length > DISPLAY_NAME_MAX) return setState({ status: 'invalid' })
    setState({ status: 'saving' })
    try {
      const saved = await updateAdminUser(user.id, body)
      setConfirmDeactivate(false)
      setState({ status: 'saved' })
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  const submit = (event) => {
    event.preventDefault()
    setConfirmDeactivate(false)
    // Désactiver un compte bloque sa connexion : confirmation demandée.
    if (user.isActive && !form.isActive && !user.isSelf) return setConfirmDeactivate(true)
    save()
  }

  return (
    <section className="admin-card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('manage.accessTitle')}</h2>
      {user.isSelf && <p className="admin-alert">{t('manage.selfNotice')}</p>}
      <form onSubmit={submit} noValidate className="admin-form-grid">
        <div className="admin-field">
          <label htmlFor={`${id}-role`}>{t('account.role')}</label>
          <select
            id={`${id}-role`}
            value={form.role}
            disabled={user.isSelf}
            onChange={(e) => setForm((current) => ({ ...current, role: e.target.value }))}
          >
            {ADMIN_ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`roles.${role}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-name`}>{t('account.name')}</label>
          <input
            id={`${id}-name`}
            type="text"
            maxLength={DISPLAY_NAME_MAX}
            value={form.displayName}
            onChange={(e) => setForm((current) => ({ ...current, displayName: e.target.value }))}
          />
        </div>
        <div className="admin-field admin-field--check">
          <input
            id={`${id}-active`}
            type="checkbox"
            checked={form.isActive}
            disabled={user.isSelf}
            onChange={(e) => setForm((current) => ({ ...current, isActive: e.target.checked }))}
            aria-describedby={`${id}-active-hint`}
          />
          <label htmlFor={`${id}-active`}>{t('manage.activeAccount')}</label>
          <p id={`${id}-active-hint`} className="admin-field__hint">
            {t('manage.hints.active')}
          </p>
        </div>
        {confirmDeactivate && (
          <div className="admin-alert" role="alert">
            <p>{t('manage.deactivateConfirm')}</p>
            <div className="admin-actions">
              <button type="button" className="button-cta" onClick={save}>
                {t('manage.deactivateYes')}
              </button>
              <button type="button" className="button-secondary" onClick={() => setConfirmDeactivate(false)}>
                {t('media.deleteNo')}
              </button>
            </div>
          </div>
        )}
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
