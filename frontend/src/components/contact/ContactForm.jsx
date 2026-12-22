import { useEffect, useId, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import {
  CONTACT_LIMITS,
  CONTACT_SUBJECTS,
  ContactRateLimitError,
  ContactRejectedError,
  sendContactMessage,
} from '../../services/api/content.js'
import { CONTACT_FIELDS, EMPTY_CONTACT, subjectFromQuery, trimContact, validateContact } from './contact-form.js'
import './contact.css'

/**
 * Formulaire de contact / partenariat (cahier § 9.3).
 *
 * Accessibilité : libellés visibles, champs obligatoires annoncés, erreurs
 * reliées aux champs (aria-invalid, aria-describedby) et résumé d'erreurs
 * focalisé à l'envoi, avec des liens vers chaque champ ; état d'envoi
 * annoncé ; confirmation focalisée avec la référence du message.
 *
 * Données : aucun champ médical, mention visible (§ 17.4) ; le champ piège
 * `website` est caché aux personnes et aux lecteurs d'écran ; la saisie est
 * conservée en cas d'erreur.
 */
export function ContactForm({ locale }) {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const id = useId()
  const [values, setValues] = useState(() => ({
    ...EMPTY_CONTACT,
    subject: subjectFromQuery(searchParams.get('objet')),
  }))
  const [website, setWebsite] = useState('')
  const [errors, setErrors] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [state, setState] = useState({ status: 'idle' })
  const summaryRef = useRef(null)
  const statusRef = useRef(null)
  const successRef = useRef(null)
  // Élément à focaliser une seule fois, au rendu qui suit un envoi (résumé
  // d'erreurs, message d'échec, confirmation) : la saisie suivante n'est
  // jamais interrompue.
  const pendingFocus = useRef(null)
  const fieldId = (field) => `${id}-${field}`

  useEffect(() => {
    if (!pendingFocus.current) return
    const targets = { summary: summaryRef, status: statusRef, success: successRef }
    const element =
      pendingFocus.current === 'first'
        ? document.getElementById(fieldId('fullName'))
        : targets[pendingFocus.current]?.current
    pendingFocus.current = null
    element?.focus()
  })

  const errorId = (field) => `${id}-${field}-error`

  function update(field, value) {
    const next = { ...values, [field]: value }
    setValues(next)
    // Après un premier envoi, les erreurs se mettent à jour pendant la saisie.
    if (submitted) setErrors(validateContact(next))
  }

  async function onSubmit(event) {
    event.preventDefault()
    if (state.status === 'sending') return
    setSubmitted(true)
    const found = validateContact(values)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      setState({ status: 'idle' })
      pendingFocus.current = 'summary'
      return
    }
    setState({ status: 'sending' })
    pendingFocus.current = null
    try {
      const { reference } = await sendContactMessage({ ...trimContact(values), locale, website })
      setState({ status: 'success', reference })
      pendingFocus.current = 'success'
    } catch (error) {
      const reason =
        error instanceof ContactRateLimitError ? 'rateLimit' : error instanceof ContactRejectedError ? 'rejected' : 'failed'
      setState({ status: 'error', reason })
      pendingFocus.current = 'status'
    }
  }

  function reset() {
    setValues({ ...EMPTY_CONTACT })
    setWebsite('')
    setErrors({})
    setSubmitted(false)
    setState({ status: 'idle' })
    // Le bouton de la confirmation disparaît : le focus revient au premier champ.
    pendingFocus.current = 'first'
  }

  if (state.status === 'success') {
    return (
      <div className="contact-success" role="status" tabIndex={-1} ref={successRef}>
        <h3>
          <T k="contact.form.successTitle" />
        </h3>
        <p>
          <T k="contact.form.successText" />
        </p>
        <p>
          <T k="contact.form.reference" /> <strong className="contact-reference">{state.reference}</strong>
        </p>
        <button type="button" className="button-secondary" onClick={reset}>
          <T k="contact.form.another" />
        </button>
      </div>
    )
  }

  const errorList = CONTACT_FIELDS.filter((field) => errors[field])
  const sending = state.status === 'sending'

  const describedBy = (field, ...extra) =>
    [errors[field] ? errorId(field) : null, ...extra].filter(Boolean).join(' ') || undefined

  const fieldError = (field) =>
    errors[field] ? (
      <p className="contact-field__error" id={errorId(field)}>
        <span className="visually-hidden">
          <T k="contact.form.errorPrefix" />{' '}
        </span>
        {errorMessage(t, field, errors[field])}
      </p>
    ) : null

  return (
    <form className="contact-form" noValidate onSubmit={onSubmit} aria-describedby={`${id}-required`}>
      <p className="contact-form__required" id={`${id}-required`}>
        <T k="contact.form.requiredNote" />
      </p>

      {errorList.length > 0 && (
        <div className="contact-errors" role="alert" tabIndex={-1} ref={summaryRef} aria-labelledby={`${id}-errors-title`}>
          <h3 id={`${id}-errors-title`}>
            <T k="contact.form.errorsTitle" values={{ count: errorList.length }} />
          </h3>
          <ul>
            {errorList.map((field) => (
              <li key={field}>
                <a href={`#${fieldId(field)}`}>{errorMessage(t, field, errors[field])}</a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={`contact-field${errors.fullName ? ' contact-field--invalid' : ''}`}>
        <label htmlFor={fieldId('fullName')}>
          <T k="contact.form.fullName" /> <span aria-hidden="true">*</span>
        </label>
        {fieldError('fullName')}
        <input
          id={fieldId('fullName')}
          name="fullName"
          type="text"
          autoComplete="name"
          required
          maxLength={CONTACT_LIMITS.fullName.max}
          value={values.fullName}
          onChange={(e) => update('fullName', e.target.value)}
          aria-invalid={errors.fullName ? 'true' : undefined}
          aria-describedby={describedBy('fullName')}
        />
      </div>

      <div className={`contact-field${errors.email ? ' contact-field--invalid' : ''}`}>
        <label htmlFor={fieldId('email')}>
          <T k="contact.form.email" /> <span aria-hidden="true">*</span>
        </label>
        {fieldError('email')}
        <input
          id={fieldId('email')}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          spellCheck="false"
          required
          maxLength={CONTACT_LIMITS.email.max}
          value={values.email}
          onChange={(e) => update('email', e.target.value)}
          aria-invalid={errors.email ? 'true' : undefined}
          aria-describedby={describedBy('email')}
        />
      </div>

      <div className={`contact-field${errors.organization ? ' contact-field--invalid' : ''}`}>
        <label htmlFor={fieldId('organization')}>
          <T k="contact.form.organization" /> <span aria-hidden="true">*</span>
        </label>
        <p className="contact-field__hint" id={`${id}-organization-hint`}>
          <T k="contact.form.organizationHint" />
        </p>
        {fieldError('organization')}
        <input
          id={fieldId('organization')}
          name="organization"
          type="text"
          autoComplete="organization"
          required
          maxLength={CONTACT_LIMITS.organization.max}
          value={values.organization}
          onChange={(e) => update('organization', e.target.value)}
          aria-invalid={errors.organization ? 'true' : undefined}
          aria-describedby={describedBy('organization', `${id}-organization-hint`)}
        />
      </div>

      <div className={`contact-field${errors.subject ? ' contact-field--invalid' : ''}`}>
        <label htmlFor={fieldId('subject')}>
          <T k="contact.form.subject" /> <span aria-hidden="true">*</span>
        </label>
        {fieldError('subject')}
        <select
          id={fieldId('subject')}
          name="subject"
          required
          value={values.subject}
          onChange={(e) => update('subject', e.target.value)}
          aria-invalid={errors.subject ? 'true' : undefined}
          aria-describedby={describedBy('subject')}
        >
          {CONTACT_SUBJECTS.map((subject) => (
            <option key={subject} value={subject}>
              {t(`contact.subjects.${subject}`)}
            </option>
          ))}
        </select>
      </div>

      <div className={`contact-field${errors.message ? ' contact-field--invalid' : ''}`}>
        <label htmlFor={fieldId('message')}>
          <T k="contact.form.message" /> <span aria-hidden="true">*</span>
        </label>
        <p className="contact-field__hint" id={`${id}-message-hint`}>
          <T k="contact.form.messageHint" />
        </p>
        <p className="contact-health-notice" id={`${id}-health`}>
          <T k="contact.form.healthNotice" />
        </p>
        {fieldError('message')}
        <textarea
          id={fieldId('message')}
          name="message"
          rows={7}
          required
          maxLength={CONTACT_LIMITS.message.max}
          value={values.message}
          onChange={(e) => update('message', e.target.value)}
          aria-invalid={errors.message ? 'true' : undefined}
          aria-describedby={describedBy('message', `${id}-message-hint`, `${id}-health`, `${id}-message-count`)}
        />
        <p className="contact-field__count" id={`${id}-message-count`}>
          <T
            k="contact.form.count"
            values={{
              count: formatNumber(values.message.trim().length, locale),
              max: formatNumber(CONTACT_LIMITS.message.max, locale),
            }}
          />
        </p>
      </div>

      {/* Champ piège (M10) : invisible, hors tabulation, ignoré des lecteurs d'écran. */}
      <div className="contact-trap" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Website</label>
        <input
          id={`${id}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {state.status === 'error' && (
        <p className="contact-form__failure" role="alert" tabIndex={-1} ref={statusRef}>
          <T k={`contact.form.${state.reason}`} />
        </p>
      )}

      <p className="visually-hidden" role="status">
        {sending ? t('contact.form.sending') : ''}
      </p>

      <button type="submit" className="button-cta" aria-disabled={sending || undefined}>
        {sending ? <T k="contact.form.sending" /> : <T k="contact.form.submit" />}
      </button>
    </form>
  )
}

/** Nombre au format de la langue (le créole suit le format français : « 3 000 »). */
function formatNumber(value, locale) {
  return new Intl.NumberFormat(locale === 'ht' ? 'fr' : locale).format(value)
}

/** Message d'erreur d'un champ, avec ses bornes. */
function errorMessage(t, field, code) {
  const limits = CONTACT_LIMITS[field] ?? {}
  return t(`contact.errors.${field}.${code}`, { min: limits.min, max: limits.max })
}
