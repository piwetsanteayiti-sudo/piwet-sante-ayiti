import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import '../components/institution/institution.css'
import { RECENT_COUNT, RecentPublications } from '../components/publications/RecentPublications.jsx'
import '../components/publications/publications.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchPublications } from '../services/api/content.js'

/**
 * Recherche (cahier § 8, maquette « Recherche et publications ») :
 * présentation de la plateforme de connaissances, publications récentes et
 * accès au catalogue complet. Les axes de recherche viendront avec leur
 * contenu validé.
 */
export default function ResearchPage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const recent = useApiResource(
    (signal) => fetchPublications({ locale, limit: RECENT_COUNT }, { signal }),
    [locale],
    { isEmpty: (data) => data.items.length === 0 },
  )
  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="nav.research" /> }]

  return (
    <>
      <title>{`${t('research.title')} | PIWÈT SANTE AYITI`}</title>
      <meta name="description" content={t('research.lead')} />
      <section className="page-intro" aria-labelledby="research-title">
        <div className="container">
          <h1 id="research-title">
            <T k="research.title" />
          </h1>
          <p className="page-intro__lead">
            <T k="research.lead" />
          </p>
          <Link to={localizedPath(locale, 'publications')} className="button-cta">
            <T k="research.cta" />
          </Link>
        </div>
      </section>
      <div className="container">
        <Breadcrumb items={crumbs} />
      </div>
      <RecentPublications id="research-publications-title" locale={locale} resource={recent} />
    </>
  )
}
