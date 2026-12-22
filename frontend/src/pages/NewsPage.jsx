import { useParams, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import '../components/institution/institution.css'
import { NewsCard } from '../components/news/NewsCard.jsx'
import { NEWS_PAGE_SIZE, readNewsPage } from '../components/news/news-format.js'
import '../components/news/news.css'
import { Pagination } from '../components/publications/Pagination.jsx'
import '../components/publications/publications.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchNewsList } from '../services/api/content.js'
import { PageMeta } from '../components/seo/PageMeta.jsx'

/**
 * Actualités (cahier § 10.1) : liste paginée, de la plus récente à la plus
 * ancienne. La page est dans l'URL (lien partageable). Aucune actualité
 * fictive (§ 22) : sans contenu publié, état vide.
 */
export default function NewsPage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const [searchParams] = useSearchParams()
  const page = readNewsPage(searchParams)
  const result = useApiResource((signal) => fetchNewsList({ locale, page, limit: NEWS_PAGE_SIZE }, { signal }), [locale, page])

  const data = result.status === 'success' ? result.data : null
  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="nav.news" /> }]

  return (
    <>
      <PageMeta title={t('nav.news')} description={t('news.lead')} />
      <section className="page-intro" aria-labelledby="news-title">
        <div className="container">
          <h1 id="news-title">
            <T k="nav.news" />
          </h1>
          <p className="page-intro__lead">
            <T k="news.lead" />
          </p>
        </div>
      </section>

      <div className="container page news-page">
        <Breadcrumb items={crumbs} />
        <div aria-live="polite">
          {result.status === 'loading' && <LoadingState />}
          {result.status === 'error' && <ErrorState onRetry={result.retry} />}
          {result.status === 'not-found' && <EmptyState messageKey="news.empty" />}
          {data && data.meta.total > 0 && (
            <p className="news-count">
              <T k="news.count" values={{ shown: data.items.length, total: data.meta.total }} />
            </p>
          )}
          {data && data.items.length === 0 && <EmptyState messageKey={data.meta.total === 0 ? 'news.empty' : 'news.pageEmpty'} />}
        </div>
        {data && data.items.length > 0 && (
          <ul className="card-grid card-grid--3 news-grid">
            {data.items.map((item) => (
              <NewsCard key={item.slug} item={item} href={localizedPath(locale, `actualites/${item.slug}`)} pageLocale={locale} />
            ))}
          </ul>
        )}
        {data && <Pagination filters={{}} page={page} totalPages={data.meta.totalPages} labelKey="news.pagination" />}
      </div>
    </>
  )
}
