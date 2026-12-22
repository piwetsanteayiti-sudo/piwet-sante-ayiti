import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RichText } from '../../../components/RichText.jsx'
import { describeAdminError, translateAdminContent } from '../../../services/api/admin.js'
import { ContentField } from './ContentField.jsx'
import { formErrors, initialForm, toApiValue, translationPayload } from './fields.js'
import { CONTENT_LOCALES, REFERENCE_LOCALE, canEditLocale, completeLocales, translationOf } from './resources.js'

/**
 * Traductions d'un contenu : un onglet par langue (marque « manquante »),
 * formulaire et aperçu côte à côte. Le Traducteur ne modifie pas la langue
 * de référence (l'API refuse aussi : 403).
 */
export function TranslationEditor({ resource, item, role, onSaved }) {
  const { t } = useTranslation()
  const complete = completeLocales(resource, item)
  const [locale, setLocale] = useState(() => CONTENT_LOCALES.find((l) => !complete.includes(l)) ?? REFERENCE_LOCALE)

  const selectTab = (index) => setLocale(CONTENT_LOCALES[(index + CONTENT_LOCALES.length) % CONTENT_LOCALES.length])

  return (
    <section className="admin-card admin-translations" aria-labelledby="translations-title">
      <h2 id="translations-title">{t('editor.translations')}</h2>
      <div className="admin-tablist" role="tablist" aria-label={t('editor.translations')}>
        {CONTENT_LOCALES.map((code, index) => {
          const selected = code === locale
          return (
            <button
              key={code}
              type="button"
              role="tab"
              id={`tab-${code}`}
              aria-controls={`panel-${code}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setLocale(code)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') selectTab(index + 1)
                if (e.key === 'ArrowLeft') selectTab(index - 1)
              }}
            >
              {t(`locales.${code}`)}
              {!complete.includes(code) && <span className="admin-tab__missing"> · {t('list.missing')}</span>}
            </button>
          )
        })}
      </div>
      <div role="tabpanel" id={`panel-${locale}`} aria-labelledby={`tab-${locale}`}>
        <TranslationForm
          key={locale}
          resource={resource}
          item={item}
          locale={locale}
          editable={canEditLocale(resource, locale, role)}
          onSaved={onSaved}
        />
      </div>
    </section>
  )
}

function TranslationForm({ resource, item, locale, editable, onSaved }) {
  const { t } = useTranslation()
  const fields = resource.translationFields
  const [form, setForm] = useState(() => initialForm(fields, translationOf(item, locale)))
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ status: 'idle' })

  const submit = async (event) => {
    event.preventDefault()
    const found = formErrors(fields, form)
    setErrors(found)
    if (Object.keys(found).length) return setState({ status: 'invalid' })
    setState({ status: 'saving' })
    try {
      const saved = await translateAdminContent(resource, item.id, locale, translationPayload(fields, form))
      setState({ status: 'saved' })
      onSaved(saved)
    } catch (error) {
      setState({ status: 'error', ...describeAdminError(error) })
    }
  }

  return (
    <div className="admin-translation">
      <form onSubmit={submit} lang={locale} noValidate>
        {!editable && <p className="admin-alert">{t('editor.referenceReadOnly')}</p>}
        {fields.map((field) => (
          <ContentField
            key={field.name}
            field={field}
            value={form[field.name]}
            error={errors[field.name]}
            disabled={!editable}
            onChange={(value) => setForm((current) => ({ ...current, [field.name]: value }))}
          />
        ))}
        <SaveFeedback state={state} />
        {editable && (
          <button type="submit" className="button-cta" disabled={state.status === 'saving'}>
            {t('editor.saveTranslation', { language: t(`locales.${locale}`) })}
          </button>
        )}
      </form>
      <Preview fields={fields} form={form} locale={locale} />
    </div>
  )
}

/** Aperçu de la langue : texte brut échappé par React, texte riche par RichText (DOMPurify). */
function Preview({ fields, form, locale }) {
  const { t } = useTranslation()
  const [heading, ...rest] = fields
  const title = toApiValue(heading, form[heading.name])
  return (
    <aside className="admin-preview" aria-label={t('editor.preview')}>
      <p className="admin-preview__label">{t('editor.preview')}</p>
      <div lang={locale}>
        {title ? <h3>{title}</h3> : <p className="admin-muted">{t('editor.previewEmpty')}</p>}
        {rest.map((field) => {
          const value = toApiValue(field, form[field.name])
          if (!value || (Array.isArray(value) && value.length === 0)) return null
          if (field.name.startsWith('seo')) return null
          if (field.type === 'rich') return <RichText key={field.name} html={value} className="admin-preview__rich" />
          if (field.type === 'list') {
            return (
              <ul key={field.name}>
                {value.map((entry) => (
                  <li key={entry}>{entry}</li>
                ))}
              </ul>
            )
          }
          return <p key={field.name}>{value}</p>
        })}
      </div>
    </aside>
  )
}

export function SaveFeedback({ state }) {
  const { t } = useTranslation()
  if (state.status === 'saved')
    return (
      <p className="admin-alert" role="status">
        {t('editor.saved')}
      </p>
    )
  if (state.status === 'unchanged')
    return (
      <p className="admin-alert" role="status">
        {t('editor.unchanged')}
      </p>
    )
  if (state.status === 'invalid')
    return (
      <p className="admin-alert admin-alert--error" role="alert">
        {t('validation.form')}
      </p>
    )
  if (state.status === 'error')
    return (
      <p className="admin-alert admin-alert--error" role="alert">
        {t(state.key)}
        {state.detail && <span lang="fr"> ({state.detail})</span>}
      </p>
    )
  return null
}
