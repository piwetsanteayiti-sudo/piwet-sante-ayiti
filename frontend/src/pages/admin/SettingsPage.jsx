import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SaveFeedback } from '../../features/admin/content/TranslationEditor.jsx'
import {
  LOCALES,
  MAX_PHONES,
  settingsErrors,
  settingsForm,
  settingsPayload,
  socialErrors,
  socialForm,
  socialPayload,
} from '../../features/admin/manage/manage-logic.js'
import { RequestState, RoleGate } from '../../features/admin/manage/ManageUi.jsx'
import { useAdminRequest } from '../../features/admin/manage/useAdminRequest.js'
import { describeAdminError, fetchAdminSettings, updateAdminSettings, updateSocialLink } from '../../services/api/admin.js'

/**
 * Paramètres du site (/admin/parametres) : Administrateur seul (matrice,
 * ligne « Paramètres »). Seuls les champs modifiés sont envoyés ; les URL
 * des réseaux sont en https (l'API revalide).
 */
export default function SettingsPage() {
  return (
    <RoleGate roles={['admin']}>
      <Settings />
    </RoleGate>
  )
}

function Settings() {
  const { t } = useTranslation()
  const request = useAdminRequest('settings', (signal) => fetchAdminSettings({ signal }))
  const settings = request.data
  return (
    <>
      <h1>{t('nav.settings')}</h1>
      <RequestState request={request}>
        {settings && (
          <>
            <SiteForm settings={settings} onSaved={request.replace} />
            <SocialLinks settings={settings} onSaved={request.replace} />
          </>
        )}
      </RequestState>
    </>
  )
}

function SiteForm({ settings, onSaved }) {
  const { t } = useTranslation()
  const id = useId()
  const [form, setForm] = useState(() => settingsForm(settings))
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ status: 'idle' })
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    const found = settingsErrors(form)
    setErrors(found)
    if (Object.keys(found).length) return setState({ status: 'invalid' })
    const body = settingsPayload(form, settings)
    if (Object.keys(body).length === 0) return setState({ status: 'unchanged' })
    setState({ status: 'saving' })
    try {
      const saved = await updateAdminSettings(body)
      setForm(settingsForm(saved))
      setState({ status: 'saved' })
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  const field = (name, label, control, hint) => (
    <div className="admin-field">
      <label htmlFor={`${id}-${name}`}>{label}</label>
      {control}
      {hint && (
        <p id={`${id}-${name}-hint`} className="admin-field__hint">
          {hint}
        </p>
      )}
      {errors[name] && (
        <p id={`${id}-${name}-error`} className="admin-field__error">
          {t(`validation.${errors[name]}`, { max: 120, items: MAX_PHONES })}
        </p>
      )}
    </div>
  )
  const aria = (name, hint = false) => ({
    id: `${id}-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': [hint && `${id}-${name}-hint`, errors[name] && `${id}-${name}-error`].filter(Boolean).join(' ') || undefined,
  })

  return (
    <section className="admin-card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('manage.siteTitle')}</h2>
      <form onSubmit={submit} noValidate className="admin-form-grid">
        {field('siteName', t('manage.siteName'), <input type="text" maxLength={120} value={form.siteName} onChange={set('siteName')} {...aria('siteName')} />)}
        {field(
          'defaultLocale',
          t('manage.defaultLocale'),
          <select value={form.defaultLocale} onChange={set('defaultLocale')} {...aria('defaultLocale')}>
            {LOCALES.map((locale) => (
              <option key={locale} value={locale}>
                {t(`locales.${locale}`)}
              </option>
            ))}
          </select>,
        )}
        {field('email', t('manage.publicEmail'), <input type="email" maxLength={254} value={form.email} onChange={set('email')} {...aria('email')} />)}
        {field(
          'phones',
          t('manage.phones'),
          <textarea rows={3} value={form.phones} onChange={set('phones')} {...aria('phones', true)} />,
          t('manage.hints.phones', { max: MAX_PHONES }),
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

function SocialLinks({ settings, onSaved }) {
  const { t } = useTranslation()
  const titleId = useId()
  const links = [...(settings.socialLinks ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)
  return (
    <section className="admin-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('manage.socialTitle')}</h2>
      <p className="admin-muted">{t('manage.socialIntro')}</p>
      {links.map((link) => (
        <SocialLinkForm key={link.network} link={link} onSaved={onSaved} />
      ))}
    </section>
  )
}

function SocialLinkForm({ link, onSaved }) {
  const { t } = useTranslation()
  const id = useId()
  const [form, setForm] = useState(() => socialForm(link))
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ status: 'idle' })
  const name = t(`manage.networks.${link.network}`, { defaultValue: link.network })

  const submit = async (event) => {
    event.preventDefault()
    const found = socialErrors(form)
    setErrors(found)
    if (Object.keys(found).length) return setState({ status: 'invalid' })
    const body = socialPayload(form, link)
    if (Object.keys(body).length === 0) return setState({ status: 'unchanged' })
    setState({ status: 'saving' })
    try {
      const saved = await updateSocialLink(link.network, body)
      const next = saved.socialLinks?.find((item) => item.network === link.network)
      if (next) setForm(socialForm(next))
      setState({ status: 'saved' })
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  return (
    <form onSubmit={submit} noValidate className="admin-social-row" aria-label={name}>
      <h3>{name}</h3>
      <div className="admin-field">
        <label htmlFor={`${id}-url`}>{t('manage.socialUrl')}</label>
        <input
          id={`${id}-url`}
          type="url"
          maxLength={500}
          placeholder="https://"
          value={form.url}
          onChange={(e) => setForm((current) => ({ ...current, url: e.target.value }))}
          aria-invalid={errors.url ? true : undefined}
          aria-describedby={errors.url ? `${id}-url-error` : undefined}
        />
        {errors.url && (
          <p id={`${id}-url-error`} className="admin-field__error">
            {t('validation.https')}
          </p>
        )}
      </div>
      <div className="admin-field">
        <label htmlFor={`${id}-order`}>{t('fields.sortOrder')}</label>
        <input
          id={`${id}-order`}
          type="number"
          min={0}
          max={100}
          value={form.sortOrder}
          onChange={(e) => setForm((current) => ({ ...current, sortOrder: e.target.value }))}
          aria-invalid={errors.sortOrder ? true : undefined}
          aria-describedby={errors.sortOrder ? `${id}-order-error` : undefined}
        />
        {errors.sortOrder && (
          <p id={`${id}-order-error`} className="admin-field__error">
            {t('validation.range', { min: 0, max: 100 })}
          </p>
        )}
      </div>
      <div className="admin-field admin-field--check">
        <input
          id={`${id}-visible`}
          type="checkbox"
          checked={form.visible}
          onChange={(e) => setForm((current) => ({ ...current, visible: e.target.checked }))}
        />
        <label htmlFor={`${id}-visible`}>{t('manage.visible')}</label>
      </div>
      <div>
        <button type="submit" className="button-secondary" disabled={state.status === 'saving'}>
          {t('manage.saveNetwork', { network: name })}
        </button>
      </div>
      <SaveFeedback state={state} />
    </form>
  )
}
