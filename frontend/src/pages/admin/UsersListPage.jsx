import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { SaveFeedback } from '../../features/admin/content/TranslationEditor.jsx'
import { formatAdminDate } from '../../features/admin/content/list-params.js'
import {
  ADMIN_ROLES,
  DISPLAY_NAME_MAX,
  inviteErrors,
  invitePayload,
  MANAGE_PAGE_SIZE,
  readUserParams,
  toSearch,
} from '../../features/admin/manage/manage-logic.js'
import { Pager, RequestState, RoleGate } from '../../features/admin/manage/ManageUi.jsx'
import { useAdminRequest } from '../../features/admin/manage/useAdminRequest.js'
import { describeAdminError, inviteAdminUser, listAdminUsers } from '../../services/api/admin.js'

/**
 * Utilisateurs (/admin/utilisateurs) : Administrateur seul (matrice, notes
 * 16 à 19). Liste avec recherche et invitation par e-mail (l'API envoie
 * l'invitation et limite leur débit).
 */
export default function UsersListPage() {
  return (
    <RoleGate roles={['admin']}>
      <UsersList />
    </RoleGate>
  )
}

function UsersList() {
  const { t } = useTranslation()
  const searchId = useId()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = readUserParams(searchParams)
  const [query, setQuery] = useState(params.q)
  const request = useAdminRequest(`${params.page}|${params.q}`, (signal) =>
    listAdminUsers({ page: params.page, limit: MANAGE_PAGE_SIZE, ...(params.q ? { q: params.q } : {}) }, { signal }),
  )
  const rows = request.data?.data ?? []
  const go = (changes) => setSearchParams(toSearch({ ...params, page: 1, ...changes }))

  return (
    <>
      <h1>{t('nav.users')}</h1>
      <InviteForm />
      <form
        className="admin-filters"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          go({ q: query.trim().slice(0, 100) })
        }}
      >
        <div className="admin-field">
          <label htmlFor={searchId}>{t('manage.searchUsers')}</label>
          <input id={searchId} type="search" maxLength={100} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button type="submit" className="button-secondary">
          {t('list.apply')}
        </button>
      </form>
      <RequestState request={request}>
        <p className="admin-muted" role="status">
          {t('list.count', { count: request.data?.meta?.total ?? rows.length })}
        </p>
        <div className="admin-table-wrap">
          <table className="admin-table admin-table--list">
            <thead>
              <tr>
                <th scope="col">{t('manage.email')}</th>
                <th scope="col">{t('account.name')}</th>
                <th scope="col">{t('account.role')}</th>
                <th scope="col">{t('manage.active')}</th>
                <th scope="col">{t('account.mfa')}</th>
                <th scope="col">{t('manage.lastSignIn')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((user) => (
                <tr key={user.id}>
                  <th scope="row">
                    <Link to={`/admin/utilisateurs/${user.id}`}>{user.email ?? t('manage.noEmail')}</Link>
                    {user.isSelf && <span className="admin-muted"> ({t('manage.you')})</span>}
                  </th>
                  <td>{user.displayName ?? '—'}</td>
                  <td>{t(`roles.${user.role}`)}</td>
                  <td>{t(user.isActive ? 'manage.yes' : 'manage.inactive')}</td>
                  <td>{t(user.mfaEnabled ? 'account.mfaOn' : 'account.mfaOff')}</td>
                  <td>{user.lastSignInAt ? formatAdminDate(user.lastSignInAt) : t('manage.never')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={params.page} totalPages={request.data?.meta?.totalPages} onPage={(page) => go({ page })} />
      </RequestState>
    </>
  )
}

function InviteForm() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const id = useId()
  const [form, setForm] = useState({ email: '', role: '', displayName: '' })
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ status: 'idle' })
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    const found = inviteErrors(form)
    setErrors(found)
    if (Object.keys(found).length) return setState({ status: 'invalid' })
    setState({ status: 'saving' })
    try {
      const user = await inviteAdminUser(invitePayload(form))
      navigate(`/admin/utilisateurs/${user.id}`)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  const error = (name) =>
    errors[name] && (
      <p id={`${id}-${name}-error`} className="admin-field__error">
        {t(`validation.${errors[name]}`, { max: DISPLAY_NAME_MAX })}
      </p>
    )
  const aria = (name) => ({ 'aria-invalid': errors[name] ? true : undefined, 'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined })

  return (
    <section className="admin-card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('manage.inviteTitle')}</h2>
      <p className="admin-muted">{t('manage.inviteIntro')}</p>
      <form onSubmit={submit} noValidate className="admin-form-grid">
        <div className="admin-field">
          <label htmlFor={`${id}-email`}>
            {t('manage.email')}
            <span aria-hidden="true"> *</span>
          </label>
          <input id={`${id}-email`} type="email" maxLength={254} value={form.email} onChange={set('email')} aria-required {...aria('email')} />
          {error('email')}
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-role`}>
            {t('account.role')}
            <span aria-hidden="true"> *</span>
          </label>
          <select id={`${id}-role`} value={form.role} onChange={set('role')} aria-required {...aria('role')}>
            <option value="">{t('editor.choose')}</option>
            {ADMIN_ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`roles.${role}`)}
              </option>
            ))}
          </select>
          {error('role')}
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-name`}>{t('account.name')}</label>
          <input id={`${id}-name`} type="text" maxLength={DISPLAY_NAME_MAX} value={form.displayName} onChange={set('displayName')} {...aria('displayName')} />
          {error('displayName')}
        </div>
        <SaveFeedback state={state} />
        <div>
          <button type="submit" className="button-cta" disabled={state.status === 'saving'}>
            {t('manage.invite')}
          </button>
        </div>
      </form>
    </section>
  )
}
