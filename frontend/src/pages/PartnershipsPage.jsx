import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { PageBanner } from '../components/PageBanner.jsx'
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
    <>
      <PageMeta title={t('nav.partnerships')} description={t('partnerships.lead')} />
      <PageBanner
        id="partnerships-title"
        crumbs={crumbs}
        title={<T k="nav.partnerships" />}
        lead={<T k="partnerships.lead" />}
      />
      <div className="container page">
        {content.status === 'loading' && <LoadingState />}
        {content.status === 'error' && <ErrorState onRetry={content.retry} />}
        {(content.status === 'empty' || content.status === 'not-found') && <EmptyState messageKey="partnerships.empty" />}

        {content.status !== 'loading' && (
          <div className="partnership-layout">
            {data && data.types.length > 0 && (
              <section className="partnership-panel" aria-labelledby="partners-title">
                <h2 id="partners-title">
                  <T k="partnerships.typesTitle" />
                </h2>
                <p>
                  <T k="partnerships.typesText" />
                </p>
                <ul className="partnership-types">
                  {data.types.map((type) => {
                    const typeLang = contentLang(type, locale)
                    return (
                      <li key={type.slug} className="partnership-card">
                        <CatalogIcon name={type.icon} size={32} />
                        <h3 lang={typeLang}>{type.label}</h3>
                        {type.description && <p lang={typeLang}>{type.description}</p>}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            {/* Carte verte « Collaborons… » : axes en liste cochée et CTA (maquette PDF) */}
            <section className="partnership-cta" aria-labelledby="partnership-cta-title">
              <h2 id="partnership-cta-title">
                <T k="partnerships.ctaTitle" />
              </h2>
              <p>
                <T k="partnerships.axesText" />
              </p>
              {data && data.axes.length > 0 && (
                <>
                  <h3 id="axes-title" className="partnership-cta__subtitle">
                    <T k="partnerships.axesTitle" />
                  </h3>
                  <ul className="partnership-axes" aria-labelledby="axes-title">
                    {data.axes.map((axis) => {
                      const axisLang = contentLang(axis, locale)
                      return (
                        <li key={axis.slug} className="partnership-axis">
                          <svg className="partnership-axis__check" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                            <path d="m5 12.5 4.5 4.5L19 7.5" />
                          </svg>
                          <div>
                            <p className="partnership-axis__label" lang={axisLang}>
                              {axis.label}
                            </p>
                            {axis.description && <p lang={axisLang}>{axis.description}</p>}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
              <p>
                <T k="partnerships.ctaText" />
              </p>
              <Link to={`${localizedPath(locale, 'contact')}?objet=partenariat`} className="button-light">
                <T k="partnerships.cta" />
                <span aria-hidden="true">→</span>
              </Link>
            </section>
          </div>
        )}
      </div>
    </>
  )
}
