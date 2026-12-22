import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import { RichText } from '../components/RichText.jsx'
import { contentLang } from '../components/institution/content-lang.js'
import '../components/institution/institution.css'
import { NewsDate } from '../components/news/NewsCard.jsx'
import { ShareLinks } from '../components/news/ShareLinks.jsx'
import '../components/news/news.css'
import { SITE_URL, isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchNews } from '../services/api/content.js'
import { PageMeta } from '../components/seo/PageMeta.jsx'
import { buildData, clientBuildData, routeEntry } from '../services/api/prerender.js'

/** Données de la fiche au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const entry = routeEntry(params)
  return entry ? buildData(() => fetchNews(entry.slug, entry.locale)) : { data: null }
}

export const clientLoader = clientBuildData

/**
 * Fiche d'une actualité (cahier § 10.1) : date, titre, résumé, couverture,
 * corps (texte riche assaini par RichText), liens de partage, titre et
 * description de la page. 404 de l'API (absente, non publiée ou
 * programmée) : message et retour à la liste.
 */
export default function NewsDetailPage({ loaderData }) {
  const { t } = useTranslation()
  const { lang, slug } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const item = useApiResource((signal) => fetchNews(slug, locale, { signal }), [slug, locale], { initial: loaderData?.data })

  const data = item.status === 'success' ? item.data : null
  const contentLocale = contentLang(data, locale)
  const listPath = localizedPath(locale, 'actualites')
  const crumbs = [
    { label: <T k="nav.home" />, to: localizedPath(locale) },
    { label: <T k="nav.news" />, to: listPath },
    { label: data ? <span lang={contentLocale}>{data.title}</span> : <T k="nav.newsDetail" /> },
  ]
  const pageTitle = data?.seoTitle ?? data?.title ?? t('nav.newsDetail')
  const description = data?.seoDescription ?? data?.summary
  // URL publique de la fiche : slug validé par le parseur de l'API.
  const pageUrl = data ? `${SITE_URL}${localizedPath(locale, `actualites/${data.slug}`)}` : null

  return (
    <div className="container page">
      <PageMeta
        title={pageTitle}
        description={description}
        image={data?.cover ? { src: data.cover.url, alt: data.cover.alt } : null}
        type={data ? 'article' : 'website'}
        publishedTime={data?.publishedAt}
        noindex={item.status === 'not-found'}
      />
      <Breadcrumb items={crumbs} />

      {item.status === 'loading' && <LoadingState />}
      {item.status === 'error' && <ErrorState onRetry={item.retry} />}
      {(item.status === 'not-found' || item.status === 'empty') && (
        <>
          <h1>
            <T k="nav.newsDetail" />
          </h1>
          <EmptyState messageKey="news.notFound">
            <Link to={listPath} className="link-arrow">
              <T k="news.backToList" />
            </Link>
          </EmptyState>
        </>
      )}

      {data && (
        <article className="news-detail">
          <header className="news-detail__header">
            <NewsDate iso={data.publishedAt} className="news-date news-date--large" />
            <h1 lang={contentLocale}>{data.title}</h1>
            {data.summary && (
              <p className="news-detail__lead" lang={contentLocale}>
                {data.summary}
              </p>
            )}
          </header>
          {data.cover && (
            <img className="news-detail__cover" src={data.cover.url} alt={data.cover.alt ?? ''} decoding="async" fetchPriority="high" />
          )}
          <RichText html={data.body} className="rich-text" lang={contentLocale} />
          <ShareLinks pageUrl={pageUrl} title={data.title} />
          <p>
            <Link to={listPath} className="link-arrow">
              <T k="news.backToList" />
            </Link>
          </p>
        </article>
      )}
    </div>
  )
}
