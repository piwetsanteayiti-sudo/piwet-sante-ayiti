import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { ContactCta } from '../components/ContactCta.jsx'
import { PageBanner } from '../components/PageBanner.jsx'
import { RichText } from '../components/RichText.jsx'
import { GovernanceChart } from '../components/institution/GovernanceChart.jsx'
import { ValueIcon } from '../components/institution/ValueIcon.jsx'
import { contentLang } from '../components/institution/content-lang.js'
import '../components/institution/institution.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchAbout } from '../services/api/content.js'
import { PageMeta } from '../components/seo/PageMeta.jsx'
import { buildData, clientBuildData, routeLocale } from '../services/api/prerender.js'

/** Sections numérotées 01, 02, 03 (maquette À propos). */
const PILLARS = ['histoire', 'mission', 'vision']

const isAboutEmpty = (about) =>
  !about.intro && about.sections.length === 0 && about.values.length === 0 && about.governance.length === 0

/** Données de la page au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const locale = routeLocale(params)
  return locale ? buildData(() => fetchAbout(locale)) : { data: null }
}

export const clientLoader = clientBuildData

/**
 * À propos (cahier § 6.1). Seuls les contenus publiés sont affichés : la
 * nature et la gouvernance (« À valider ») restent masquées tant que
 * l'institution ne les a pas validées. Le profil du fondateur n'est présenté
 * que sur sa page dédiée (décision du 22/12/2026).
 */
export default function AboutPage({ loaderData }) {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'

  const about = useApiResource((signal) => fetchAbout(locale, { signal }), [locale], {
    isEmpty: isAboutEmpty,
    initial: loaderData?.data,
  })

  const crumbs = [
    { label: <T k="nav.home" />, to: localizedPath(locale) },
    { label: <T k="nav.about" /> },
  ]
  const intro = about.data?.intro

  return (
    <>
      <PageMeta title={intro?.seoTitle ?? intro?.title ?? t('nav.about')} description={intro?.seoDescription ?? intro?.summary} />

      <PageBanner
        id="about-title"
        crumbs={crumbs}
        title={intro?.title ?? <T k="nav.about" />}
        titleLang={contentLang(intro, locale)}
        lead={intro?.summary}
        leadLang={contentLang(intro, locale)}
      />
      {about.status !== 'success' && (
        <div className="container page">
          {about.status === 'loading' && <LoadingState />}
          {about.status === 'error' && <ErrorState onRetry={about.retry} />}
          {(about.status === 'empty' || about.status === 'not-found') && (
            <p>
              <T k="about.empty" />
            </p>
          )}
        </div>
      )}

      {about.status === 'success' && <AboutContent about={about.data} locale={locale} />}
    </>
  )
}

function AboutContent({ about, locale }) {
  const section = (slug) => about.sections.find((s) => s.slug === slug)
  const pillars = PILLARS.map(section).filter(Boolean)
  const nature = section('nature')
  const governanceIntro = section('gouvernance')

  return (
    <>
      {pillars.length > 0 && (
        <section className="section">
          <div className="container">
            <ol className="card-grid card-grid--3">
              {pillars.map((pillar, index) => (
                <li key={pillar.slug} id={`apropos-${pillar.slug}`} className="card pillar" lang={contentLang(pillar, locale)}>
                  <span className="pillar__number" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h2>{pillar.title}</h2>
                  {pillar.summary && <p>{pillar.summary}</p>}
                  <RichText html={pillar.body} className="rich-text" />
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {about.values.length > 0 && (
        <section className="section" aria-labelledby="about-values-title">
          <div className="container">
            <h2 id="about-values-title">
              <T k="about.valuesTitle" />
            </h2>
            <ul className="values-grid">
              {about.values.map((value) => (
                <li key={value.code} className="value-item" lang={contentLang(value, locale)}>
                  <ValueIcon name={value.icon} />
                  <span>{value.label}</span>
                  {value.description && <small>{value.description}</small>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {nature && (
        <section id="apropos-nature" className="section" aria-labelledby="about-nature-title">
          <div className="container nature" lang={contentLang(nature, locale)}>
            <h2 id="about-nature-title">{nature.title}</h2>
            <div>
              {nature.summary && <p>{nature.summary}</p>}
              <RichText html={nature.body} className="rich-text" />
            </div>
          </div>
        </section>
      )}

      {about.governance.length > 0 && (
        <section id="apropos-gouvernance" className="section" aria-labelledby="about-governance-title">
          <div className="container">
            <h2 id="about-governance-title" lang={contentLang(governanceIntro, locale)}>
              {governanceIntro?.title ?? <T k="about.governanceTitle" />}
            </h2>
            {governanceIntro?.summary && (
              <p className="section__lead" lang={contentLang(governanceIntro, locale)}>
                {governanceIntro.summary}
              </p>
            )}
            <GovernanceChart nodes={about.governance} pageLocale={locale} labelledBy="about-governance-title" />
          </div>
        </section>
      )}

      <div className="container">
        <ContactCta locale={locale} />
      </div>
    </>
  )
}
