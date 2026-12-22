import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import '../components/institution/institution.css'
import { Pagination } from '../components/publications/Pagination.jsx'
import { PublicationCard } from '../components/publications/PublicationCard.jsx'
import { PublicationFilters } from '../components/publications/PublicationFilters.jsx'
import { PublicationSearch } from '../components/publications/PublicationSearch.jsx'
import { PAGE_SIZE, readFilters } from '../components/publications/publication-filters.js'
import '../components/publications/publications.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchPublications } from '../services/api/content.js'
import { PageMeta } from '../components/seo/PageMeta.jsx'

/**
 * Catalogue des publications (cahier § 8, maquette « Recherche et
 * publications ») : filtres par catégorie et par année, recherche libre,
 * 6 cartes par page. L'état des filtres est dans l'URL (lien partageable).
 * Aucune publication fictive (§ 5.3) : sans contenu publié, état vide.
 */
export default function PublicationsPage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const [searchParams] = useSearchParams()
  const filters = readFilters(searchParams)
  const result = useApiResource(
    (signal) => fetchPublications({ locale, ...filters, limit: PAGE_SIZE }, { signal }),
    [locale, filters.category, filters.year, filters.q, filters.page],
  )

  // Les filtres restent affichés pendant le chargement de la page suivante :
  // dernières facettes reçues, mémorisées pendant le rendu (sans effet).
  const [facets, setFacets] = useState(null)
  const loadedFacets = result.status === 'success' ? result.data.facets : null
  if (loadedFacets && loadedFacets !== facets) setFacets(loadedFacets)

  const data = result.status === 'success' ? result.data : null
  // Aucune publication publiée : ni filtres à zéro, ni recherche, seulement l'état vide.
  const catalogEmpty = facets?.total === 0
  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="nav.publications" /> }]

  return (
    <>
      <PageMeta title={t('nav.publications')} description={t('research.lead')} />
      <section className="page-intro" aria-labelledby="publications-title">
        <div className="container">
          <h1 id="publications-title">
            <T k="nav.publications" />
          </h1>
          <p className="page-intro__lead">
            <T k="research.lead" />
          </p>
        </div>
      </section>

      <div className="container page publications-page">
        <Breadcrumb items={crumbs} />
        <div className="publications-layout">
          {facets && !catalogEmpty && <PublicationFilters filters={filters} facets={facets} />}

          <div className="publications-results">
            {!catalogEmpty && <PublicationSearch filters={filters} />}
            <div aria-live="polite">
              {result.status === 'loading' && <LoadingState />}
              {result.status === 'error' && <ErrorState onRetry={result.retry} />}
              {result.status === 'not-found' && <EmptyState messageKey="publications.empty" />}
              {data && !catalogEmpty && (
                <p className="publications-count">
                  <T k="publications.count" values={{ shown: data.items.length, total: data.meta.total }} />
                </p>
              )}
              {data && data.items.length === 0 && (
                <EmptyState messageKey={catalogEmpty ? 'publications.empty' : 'publications.noResults'} />
              )}
            </div>
            {data && data.items.length > 0 && (
              <ul className="card-grid card-grid--3 publication-grid">
                {data.items.map((item) => (
                  <PublicationCard
                    key={item.slug}
                    item={item}
                    href={localizedPath(locale, `publications/${item.slug}`)}
                    pageLocale={locale}
                  />
                ))}
              </ul>
            )}
            {data && <Pagination filters={filters} page={filters.page} totalPages={data.meta.totalPages} />}
          </div>
        </div>
      </div>
    </>
  )
}
