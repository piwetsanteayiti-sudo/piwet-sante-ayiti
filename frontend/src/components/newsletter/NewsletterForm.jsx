import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import {
  NewsletterRateLimitError,
  NewsletterRejectedError,
  NewsletterUnavailableError,
  subscribeNewsletter,
} from '../../services/api/newsletter.js'
import { EMAIL_MAX, validateSubscription } from './newsletter-logic.js'
import './newsletter.css'

/**
 * Inscription à l'infolettre (cahier § 9, M8) : adresse, consentement
 * explicite (case non cochée par défaut, texte versionné côté API) et champ
 * piège. Le message de succès est le même que l'adresse soit nouvelle ou
 * déjà inscrite : il invite à vérifier sa boîte de réception.
 */
export function NewsletterForm({ locale }) {
  const { t } = useTranslation()
  const id = useId()
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('')
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ status: 'idle' })
  const statusRef = useRef(null)

  async function onSubmit(event) {
    event.preventDefault()
    const found = validateSubscription({ email, consent })
    setErrors(found)
    if (Object.keys(found).length > 0) {
      document.getElementById(`${id}-${found.email ? 'email' : 'consent'}`)?.focus()
      return
    }
    setState({ status: 'sending' })
    try {
      await subscribeNewsletter({ email: email.trim(), locale, website })
      setState({ status: 'success' })
      setEmail('')
      setConsent(false)
    } catch (error) {
      const reason =
        error instanceof NewsletterRateLimitError
          ? 'rateLimit'
          : error instanceof NewsletterRejectedError
            ? 'rejected'
            : error instanceof NewsletterUnavailableError
              ? 'unavailable'
              : 'failed'
      setState({ status: 'error', reason })
    }
    requestAnimationFrame(() => statusRef.current?.focus())
  }

  if (state.status === 'success') {
    return (
      <p className="newsletter-form__success" role="status" tabIndex={-1} ref={statusRef}>
        <T k="newsletter.success" />
      </p>
    )
  }

  const describe = (field) => (errors[field] ? `${id}-${field}-error` : undefined)
  // Maquette p. 9 : champ et bouton accolés, sans libellé visible. Le libellé
  // reste dans le code (lecteurs d'écran) et le texte d'aide sert d'exemple.
  return (
    <form className="newsletter-form" onSubmit={onSubmit} noValidate>
      <label htmlFor={`${id}-email`} className="visually-hidden">
        <T k="newsletter.emailLabel" />
      </label>
      <div className="newsletter-form__row">
        <input
          id={`${id}-email`}
          type="email"
          name="email"
          autoComplete="email"
          placeholder={t('newsletter.emailLabel')}
          maxLength={EMAIL_MAX}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describe('email')}
          required
        />
        <button type="submit" className="newsletter-form__submit" disabled={state.status === 'sending'}>
          <T k={state.status === 'sending' ? 'newsletter.sending' : 'newsletter.submit'} />
        </button>
      </div>
      {errors.email && (
        <p id={`${id}-email-error`} className="newsletter-form__error">
          <T k={errors.email} />
        </p>
      )}
      <div className="newsletter-form__consent">
        <input
          id={`${id}-consent`}
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          aria-invalid={errors.consent ? true : undefined}
          aria-describedby={describe('consent')}
          required
        />
        <label htmlFor={`${id}-consent`}>
          <T k="newsletter.consent" />
        </label>
      </div>
      {errors.consent && (
        <p id={`${id}-consent-error`} className="newsletter-form__error">
          <T k={errors.consent} />
        </p>
      )}

      {/* Champ piège (M10) : invisible, hors tabulation, ignoré des lecteurs d'écran. */}
      <div className="newsletter-trap" aria-hidden="true">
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
        <p className="newsletter-form__failure" role="alert" tabIndex={-1} ref={statusRef}>
          {t(`newsletter.failure.${state.reason}`)}
        </p>
      )}
    </form>
  )
}
