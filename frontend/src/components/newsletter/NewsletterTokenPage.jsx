import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Breadcrumb } from '../Breadcrumb.jsx'
import { T } from '../../i18n/T.jsx'
import { isLocale, localizedPath } from '../../config/site.js'
import {
  NewsletterInvalidLinkError,
  NewsletterRateLimitError,
  NewsletterUnavailableError,
  confirmNewsletter,
  unsubscribeNewsletter,
} from '../../services/api/newsletter.js'
import { PageMeta } from '../seo/PageMeta.jsx'
import { readToken } from './newsletter-logic.js'
import './newsletter.css'

const ACTIONS = { confirm: confirmNewsletter, unsubscribe: unsubscribeNewsletter }

/**
 * Pages des liens de l'e-mail (M8) : /infolettre/confirmation et
 * /infolettre/desabonnement. Le jeton est lu dans le fragment (#jeton=…),
 * jamais envoyé au serveur du site, puis effacé de l'adresse et de
 * l'historique. L'action demande un clic : un logiciel qui ouvre les liens
 * des e-mails (antivirus, aperçu) ne confirme ni ne désabonne à la place de
 * la personne. Page exclue de l'indexation et du sitemap.
 */
export function NewsletterTokenPage({ kind }) {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const location = useLocation()
  const navigate = useNavigate()
  const token = useRef(null)
  const [state, setState] = useState({ status: 'ready' })

  // Lecture et effacement du jeton à l'arrivée (aucun rendu ne dépend du
  // jeton avant le clic : HTML pré-rendu et hydratation identiques).
  // L'effacement passe par le routeur : l'adresse, l'historique et les liens
  // qui dépendent de l'adresse (sélecteur de langue) sont mis à jour. Un jeton
  // déjà lu n'est jamais écrasé : en mode strict, React rejoue cet effet après
  // l'effacement.
  useEffect(() => {
    token.current = readToken(location.hash) ?? token.current
    if (location.hash) navigate({ pathname: location.pathname, search: location.search }, { replace: true, preventScrollReset: true })
  }, [location.hash, location.pathname, location.search, navigate])

  async function act() {
    if (!token.current) {
      setState({ status: 'error', reason: 'invalid' })
      return
    }
    setState({ status: 'sending' })
    try {
      await ACTIONS[kind](token.current)
      token.current = null
      setState({ status: 'success' })
    } catch (error) {
      const reason =
        error instanceof NewsletterInvalidLinkError
          ? 'invalid'
          : error instanceof NewsletterRateLimitError
            ? 'rateLimit'
            : error instanceof NewsletterUnavailableError
              ? 'unavailable'
              : 'failed'
      setState({ status: 'error', reason })
    }
  }

  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k={`newsletter.${kind}.title`} /> }]

  return (
    <div className="container page newsletter-token-page">
      <PageMeta title={t(`newsletter.${kind}.title`)} description={t(`newsletter.${kind}.lead`)} noindex />
      <Breadcrumb items={crumbs} />
      <h1>
        <T k={`newsletter.${kind}.title`} />
      </h1>
      <div aria-live="polite">
        {state.status === 'success' ? (
          <p className="newsletter-token-page__success" role="status">
            <T k={`newsletter.${kind}.success`} />
          </p>
        ) : (
          <>
            <p>
              <T k={`newsletter.${kind}.lead`} />
            </p>
            <button type="button" className="button-cta" onClick={act} disabled={state.status === 'sending'}>
              <T k={state.status === 'sending' ? 'newsletter.sending' : `newsletter.${kind}.action`} />
            </button>
            {state.status === 'error' && (
              <p className="newsletter-form__failure" role="alert">
                {t(`newsletter.linkFailure.${state.reason}`)}
              </p>
            )}
          </>
        )}
      </div>
      <p>
        <Link to={localizedPath(locale)} className="link-arrow">
          <T k="newsletter.backHome" />
        </Link>
      </p>
    </div>
  )
}
