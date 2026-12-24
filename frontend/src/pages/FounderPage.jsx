import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import { ContactCta } from '../components/ContactCta.jsx'
import { RichText } from '../components/RichText.jsx'
import portrait640 from '../assets/fondateur-portrait-640.webp'
import { FounderPortrait } from '../components/institution/FounderCard.jsx'
import { contentLang } from '../components/institution/content-lang.js'
import '../components/institution/institution.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchFounder } from '../services/api/content.js'
import { PageMeta } from '../components/seo/PageMeta.jsx'
import { buildData, clientBuildData, routeLocale } from '../services/api/prerender.js'

/** Données de la page au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const locale = routeLocale(params)
  return locale ? buildData(() => fetchFounder(locale)) : { data: null }
}

export const clientLoader = clientBuildData

/**
 * Profil du fondateur (cahier § 6.2). Tant que l'institution n'a pas validé
 * le profil (orthographe, diplômes, biographie, photo), l'API répond 404 :
 * la page affiche « Profil en cours de validation » (décision du 21/12/2026).
 */
export default function FounderPage({ loaderData }) {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const founder = useApiResource((signal) => fetchFounder(locale, { signal }), [locale], { initial: loaderData?.data })

  const crumbs = [
    { label: <T k="nav.home" />, to: localizedPath(locale) },
    { label: <T k="nav.about" />, to: localizedPath(locale, 'a-propos') },
    { label: <T k="nav.founder" /> },
  ]

  return (
    <div className="container page">
      <PageMeta
        title={founder.data?.fullName ?? t('nav.founder')}
        description={founder.data?.shortBio ?? t('footer.founderLink')}
        image={{ src: portrait640, alt: t('founder.portraitAlt', { name: founder.data?.fullName ?? 'PIWÈT SANTE AYITI' }) }}
        type="profile"
      />
      <Breadcrumb items={crumbs} />

      {founder.status === 'success' ? (
        <FounderProfile founder={founder.data} locale={locale} />
      ) : (
        <h1>
          <T k="nav.founder" />
        </h1>
      )}

      {founder.status === 'loading' && <LoadingState />}
      {founder.status === 'error' && <ErrorState onRetry={founder.retry} />}
      {founder.status === 'not-found' && (
        <div className="async-state async-state--empty">
          <p>
            <T k="founder.pending" />
          </p>
          <Link to={localizedPath(locale, 'a-propos')} className="link-arrow">
            <T k="founder.backToAbout" />
          </Link>
        </div>
      )}
    </div>
  )
}

function FounderProfile({ founder, locale }) {
  const lang = contentLang(founder, locale)
  return (
    <article className="founder-card founder-profile" lang={lang}>
      <FounderPortrait fullName={founder.fullName} />
      <div>
        <h1 className="founder-card__name">{founder.fullName}</h1>
        <p className="founder-card__role">{founder.role}</p>

        {founder.education.length > 0 && (
          <section aria-labelledby="founder-education-title">
            <h2 id="founder-education-title">
              <T k="founder.education" />
            </h2>
            <ul className="founder-card__education">
              {founder.education.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        {(founder.shortBio || founder.biography) && (
          <section aria-labelledby="founder-bio-title">
            <h2 id="founder-bio-title">
              <T k="founder.biography" />
            </h2>
            {founder.shortBio && <p>{founder.shortBio}</p>}
            <RichText html={founder.biography} className="rich-text" />
          </section>
        )}

        {founder.profileUrl && (
          <p>
            <a href={founder.profileUrl} target="_blank" rel="noopener noreferrer" className="link-arrow">
              <T k="founder.externalProfile" />
            </a>
          </p>
        )}

        <ContactCta locale={locale} />
      </div>
    </article>
  )
}
