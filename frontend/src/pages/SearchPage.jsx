import { Link, useParams, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import { Pagination } from '../components/publications/Pagination.jsx'
import '../components/publications/publications.css'
import { SearchForm } from '../components/search/SearchForm.jsx'
import { SearchResult } from '../components/search/SearchResult.jsx'
import {
  SEARCH_PAGE_SIZE,
  SEARCH_TYPES,
  isSearchable,
  readSearchParams,
  searchToQuery,
} from '../components/search/search-logic.js'
import '../components/search/search.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchSearch } from '../services/api/content.js'

/** Limite de débit de l'API atteinte (30 recherches par minute). */
const isRateLimited = (error) => error?.response?.status === 429

/**
 * Résultats de la recherche globale (cahier § 10.2) : saisie, type et page
 * dans l'URL (lien partageable), filtre par type avec compteurs, résultats
 * paginés. Page exclue de l'indexation (contenu dépendant de la saisie).
 */
export default function SearchPage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const [searchParams] = useSearchParams()
  const { q, type, page } = readSearchParams(searchParams)
  const searchable = isSearchable(q)

  const result = useApiResource(
    (signal) =>
      searchable ? fetchSearch({ q, locale, type, page, limit: SEARCH_PAGE_SIZE }, { signal }) : Promise.resolve(null),
    [q, locale, type, page],
  )
  const data = searchable && result.status === 'success' ? result.data : null
  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="search.title" /> }]
  const allCount = data ? SEARCH_TYPES.reduce((sum, key) => sum + data.counts[key], 0) : 0

  return (
    <>
      <title>{`${searchable ? `${q} – ` : ''}${t('search.title')} | PIWÈT SANTE AYITI`}</title>
      <meta name="description" content={t('search.lead')} />
      <meta name="robots" content="noindex, follow" />
      <section className="page-intro" aria-labelledby="search-title">
        <div className="container">
          <h1 id="search-title">
            <T k="search.title" />
          </h1>
          <p className="page-intro__lead">
            <T k="search.lead" />
          </p>
          <SearchForm key={q} locale={locale} defaultValue={q} className="search-form search-form--page" />
        </div>
      </section>

      <div className="container page search-page">
        <Breadcrumb items={crumbs} />

        {data && allCount > 0 && (
          <nav className="search-filters" aria-label={t('search.filters')}>
            <ul>
              <li>
                <Link to={{ search: searchToQuery({ q }) }} aria-current={type === null ? 'page' : undefined}>
                  <T k="search.all" /> <span className="search-filters__count">({allCount})</span>
                </Link>
              </li>
              {SEARCH_TYPES.filter((key) => data.counts[key] > 0 || key === type).map((key) => (
                <li key={key}>
                  <Link to={{ search: searchToQuery({ q, type: key }) }} aria-current={type === key ? 'page' : undefined}>
                    <T k={`search.types.${key}`} /> <span className="search-filters__count">({data.counts[key]})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div aria-live="polite">
          {!searchable && <EmptyState messageKey={q ? 'search.tooShort' : 'search.prompt'} />}
          {searchable && result.status === 'loading' && <LoadingState />}
          {searchable && result.status === 'error' &&
            (isRateLimited(result.error) ? (
              <div className="async-state async-state--error" role="alert">
                <p>
                  <T k="search.rateLimited" />
                </p>
              </div>
            ) : (
              <ErrorState onRetry={result.retry} />
            ))}
          {data && data.meta.total > 0 && (
            <p className="search-count">
              <T k="search.count" values={{ total: data.meta.total, q }} />
            </p>
          )}
          {data && data.items.length === 0 && (
            <EmptyState messageKey={data.meta.total === 0 ? 'search.empty' : 'search.pageEmpty'} />
          )}
        </div>

        {data && data.items.length > 0 && (
          <ol className="search-results">
            {data.items.map((item) => (
              <SearchResult key={`${item.type}-${item.slug}`} result={item} q={q} pageLocale={locale} />
            ))}
          </ol>
        )}
        {data && (
          <Pagination
            filters={{ q, type }}
            page={page}
            totalPages={data.meta.totalPages}
            labelKey="search.pagination"
            toSearch={searchToQuery}
          />
        )}
      </div>
    </>
  )
}
