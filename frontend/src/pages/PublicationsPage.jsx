import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { ContactCta } from '../components/ContactCta.jsx'
import { PageBanner } from '../components/PageBanner.jsx'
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
 * Recherche et publications (cahier § 8, maquette « Recherche et
 * publications ») : présentation de la plateforme de connaissances et
 * catalogue des publications, qui reprend l'ancienne page « Recherche »
 * (décision du 23/12/2026). Filtres par catégorie et par année, recherche libre,
 * 6 cartes par page. L'état des filtres est dans l'URL (lien partageable).
 * Aucune publication fictive (§ 5.3). Catalogue vide : les filtres (compteurs
 * à zéro) et la recherche restent affichés comme dans la maquette, et l'état
 * vide occupe la zone des résultats (décision du 23/12/2026).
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
  // Aucune publication publiée : message « aucune publication » au lieu du compteur.
  const catalogEmpty = facets?.total === 0
  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="research.title" /> }]

  return (
    <>
      <PageMeta title={t('research.title')} description={t('research.lead')} />
      <PageBanner id="publications-title" crumbs={crumbs} title={<T k="research.title" />} lead={<T k="research.lead" />} />

      <div className="container page publications-page">
        <div className="publications-layout">
          {facets && <PublicationFilters filters={filters} facets={facets} />}

          <div className="publications-results">
            <PublicationSearch filters={filters} />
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
            {data && data.items.length > 0 && (
              <Pagination filters={filters} page={filters.page} totalPages={data.meta.totalPages} alwaysShow />
            )}
            <ContactCta locale={locale} />
          </div>
        </div>
      </div>
    </>
  )
}
