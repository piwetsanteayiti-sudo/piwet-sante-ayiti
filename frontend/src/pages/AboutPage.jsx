import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import { RichText } from '../components/RichText.jsx'
import { FounderCard } from '../components/institution/FounderCard.jsx'
import { GovernanceChart } from '../components/institution/GovernanceChart.jsx'
import { ValueIcon } from '../components/institution/ValueIcon.jsx'
import { contentLang } from '../components/institution/content-lang.js'
import '../components/institution/institution.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchAbout, fetchFounder } from '../services/api/content.js'

/** Sections numérotées 01, 02, 03 (maquette À propos). */
const PILLARS = ['histoire', 'mission', 'vision']

const isAboutEmpty = (about) =>
  !about.intro && about.sections.length === 0 && about.values.length === 0 && about.governance.length === 0

/**
 * À propos (cahier § 6.1). Seuls les contenus publiés sont affichés : la
 * nature, la gouvernance et le fondateur (« À valider ») restent masqués tant
 * que l'institution ne les a pas validés.
 */
export default function AboutPage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'

  const about = useApiResource((signal) => fetchAbout(locale, { signal }), [locale], {
    isEmpty: isAboutEmpty,
  })
  const founder = useApiResource((signal) => fetchFounder(locale, { signal }), [locale])

  const crumbs = [
    { label: <T k="nav.home" />, to: localizedPath(locale) },
    { label: <T k="nav.about" /> },
  ]
  const intro = about.data?.intro

  return (
    <>
      <title>{`${intro?.seoTitle ?? t('nav.about')} | PIWÈT SANTE AYITI`}</title>
      {intro?.seoDescription && <meta name="description" content={intro.seoDescription} />}

      <div className="container page">
        <Breadcrumb items={crumbs} />
        <h1 lang={contentLang(intro, locale)}>{intro?.title ?? <T k="nav.about" />}</h1>
        {intro?.summary && (
          <p className="section__lead" lang={contentLang(intro, locale)}>
            {intro.summary}
          </p>
        )}
        {about.status === 'loading' && <LoadingState />}
        {about.status === 'error' && <ErrorState onRetry={about.retry} />}
        {(about.status === 'empty' || about.status === 'not-found') && (
          <p>
            <T k="about.empty" />
          </p>
        )}
      </div>

      {about.status === 'success' && <AboutContent about={about.data} locale={locale} />}

      {founder.status === 'success' && (
        <section className="section section--tinted" aria-labelledby="about-founder-title">
          <div className="container">
            <h2 id="about-founder-title">
              <T k="about.founderTitle" />
            </h2>
            <FounderCard
              founder={founder.data}
              pageLocale={locale}
              profileHref={localizedPath(locale, 'fondateur')}
              headingLevel={3}
            />
          </div>
        </section>
      )}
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
                <li key={pillar.slug} id={`apropos-${pillar.slug}`} className="card" lang={contentLang(pillar, locale)}>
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
        <section className="section section--tinted" aria-labelledby="about-values-title">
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
    </>
  )
}
