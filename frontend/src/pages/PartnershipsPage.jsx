import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import { CatalogIcon } from '../components/catalog/CatalogIcon.jsx'
import '../components/catalog/catalog.css'
import { contentLang } from '../components/institution/content-lang.js'
import '../components/institution/institution.css'
import '../components/partnerships/partnerships.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchPartnerships } from '../services/api/content.js'
import { PageMeta } from '../components/seo/PageMeta.jsx'
import { buildData, clientBuildData, routeLocale } from '../services/api/prerender.js'

const isEmpty = (data) => data.types.length === 0 && data.axes.length === 0

/** Données de la page au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const locale = routeLocale(params)
  return locale ? buildData(() => fetchPartnerships(locale)) : { data: null }
}

export const clientLoader = clientBuildData

/**
 * Partenariats (cahier § 9.1, 9.2 ; maquette partenariats-contact) : types de
 * partenaires, axes de collaboration et appel à l'action « Devenir
 * partenaire » vers le formulaire, objet présélectionné.
 */
export default function PartnershipsPage({ loaderData }) {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const content = useApiResource((signal) => fetchPartnerships(locale, { signal }), [locale], {
    isEmpty,
    initial: loaderData?.data,
  })

  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="nav.partnerships" /> }]
  const data = content.status === 'success' ? content.data : null

  return (
    <div className="container page">
      <PageMeta title={t('nav.partnerships')} description={t('partnerships.lead')} />
      <Breadcrumb items={crumbs} />
      <h1>
        <T k="nav.partnerships" />
      </h1>
      <p className="section__lead">
        <T k="partnerships.lead" />
      </p>

      {content.status === 'loading' && <LoadingState />}
      {content.status === 'error' && <ErrorState onRetry={content.retry} />}
      {(content.status === 'empty' || content.status === 'not-found') && <EmptyState messageKey="partnerships.empty" />}

      {data && data.types.length > 0 && (
        <section className="partnership-section" aria-labelledby="partners-title">
          <h2 id="partners-title">
            <T k="partnerships.typesTitle" />
          </h2>
          <p>
            <T k="partnerships.typesText" />
          </p>
          <ul className="card-grid card-grid--3">
            {data.types.map((type) => {
              const typeLang = contentLang(type, locale)
              return (
                <li key={type.slug} className="card partnership-card">
                  <CatalogIcon name={type.icon} size={40} />
                  <h3 lang={typeLang}>{type.label}</h3>
                  {type.description && <p lang={typeLang}>{type.description}</p>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {data && data.axes.length > 0 && (
        <section className="partnership-section" aria-labelledby="axes-title">
          <h2 id="axes-title">
            <T k="partnerships.axesTitle" />
          </h2>
          <p>
            <T k="partnerships.axesText" />
          </p>
          <ul className="partnership-axes">
            {data.axes.map((axis) => {
              const axisLang = contentLang(axis, locale)
              return (
                <li key={axis.slug} className="partnership-axis">
                  <CatalogIcon name={axis.icon} size={32} />
                  <div>
                    <h3 lang={axisLang}>{axis.label}</h3>
                    {axis.description && <p lang={axisLang}>{axis.description}</p>}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {content.status !== 'loading' && (
        <section className="partnership-cta" aria-labelledby="partnership-cta-title">
          <h2 id="partnership-cta-title">
            <T k="partnerships.ctaTitle" />
          </h2>
          <p>
            <T k="partnerships.ctaText" />
          </p>
          <Link to={`${localizedPath(locale, 'contact')}?objet=partenariat`} className="button-cta">
            <T k="partnerships.cta" />
          </Link>
        </section>
      )}
    </div>
  )
}
