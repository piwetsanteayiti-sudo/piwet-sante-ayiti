import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import { RichText } from '../components/RichText.jsx'
import { contentLang } from '../components/institution/content-lang.js'
import '../components/institution/institution.css'
import { PdfLink, PublicationBadge, PublicationMeta } from '../components/publications/PublicationCard.jsx'
import { doiHref, formatFileSize } from '../components/publications/publication-format.js'
import '../components/publications/publications.css'
import { isLocale, localizedPath } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchPublication } from '../services/api/content.js'
import { PageMeta } from '../components/seo/PageMeta.jsx'
import { buildData, clientBuildData, routeEntry } from '../services/api/prerender.js'

/** Données de la fiche au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const entry = routeEntry(params)
  return entry ? buildData(() => fetchPublication(entry.slug, entry.locale)) : { data: null }
}

export const clientLoader = clientBuildData

/**
 * Fiche d'une publication (cahier § 8) : catégorie, titre, date et auteurs,
 * résumé, description (texte riche assaini), mots-clés, DOI, licence et
 * téléchargement du PDF. 404 de l'API (absente ou non publiée) : message.
 */
export default function PublicationDetailPage({ loaderData }) {
  const { t, i18n } = useTranslation()
  const { lang, slug } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const item = useApiResource((signal) => fetchPublication(slug, locale, { signal }), [slug, locale], {
    initial: loaderData?.data,
  })

  const data = item.status === 'success' ? item.data : null
  const contentLocale = contentLang(data, locale)
  const listPath = localizedPath(locale, 'publications')
  const crumbs = [
    { label: <T k="nav.home" />, to: localizedPath(locale) },
    { label: <T k="nav.publications" />, to: listPath },
    { label: data ? <span lang={contentLocale}>{data.title}</span> : <T k="nav.publicationDetail" /> },
  ]
  const pageTitle = data?.seoTitle ?? data?.title ?? t('nav.publicationDetail')
  const description = data?.seoDescription ?? data?.summary
  const size = data?.pdf ? formatFileSize(data.pdf.sizeBytes, t, i18n.language) : null

  return (
    <div className="container page">
      <PageMeta
        title={pageTitle}
        description={description}
        image={data?.cover ? { src: data.cover.url, alt: data.cover.alt } : null}
        type={data ? 'article' : 'website'}
        publishedTime={data?.publicationDate}
        noindex={item.status === 'not-found'}
      />
      <Breadcrumb items={crumbs} />

      {item.status === 'loading' && <LoadingState />}
      {item.status === 'error' && <ErrorState onRetry={item.retry} />}
      {(item.status === 'not-found' || item.status === 'empty') && (
        <>
          <h1>
            <T k="nav.publicationDetail" />
          </h1>
          <EmptyState messageKey="publications.notFound">
            <Link to={listPath} className="link-arrow">
              <T k="publications.backToList" />
            </Link>
          </EmptyState>
        </>
      )}

      {data && (
        <article className="publication-detail">
          <header className="publication-detail__header">
            <PublicationBadge type={data.type} />
            <h1 lang={contentLocale}>{data.title}</h1>
            <PublicationMeta item={data} lang={contentLocale} className="publication-meta publication-meta--large" />
          </header>

          <div className="publication-detail__layout">
            <div className="publication-detail__main">
              {data.summary && (
                <p className="publication-detail__lead" lang={contentLocale}>
                  {data.summary}
                </p>
              )}
              <RichText html={data.description} className="rich-text" lang={contentLocale} />
              {data.keywords.length > 0 && (
                <section aria-labelledby="publication-keywords">
                  <h2 id="publication-keywords" className="publication-detail__subtitle">
                    <T k="publications.keywords" />
                  </h2>
                  <ul className="publication-keywords" lang={contentLocale}>
                    {data.keywords.map((keyword) => (
                      <li key={keyword}>{keyword}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside className="publication-detail__aside" aria-label={t('publications.aboutDocument')}>
              {data.cover && (
                <img
                  className="publication-detail__cover"
                  src={data.cover.url}
                  alt={data.cover.alt ?? ''}
                  decoding="async"
                  fetchPriority="high"
                />
              )}
              {data.pdf ? (
                <PdfLink item={data} className="button-cta publication-detail__download">
                  <span className="publication-glyph" aria-hidden="true">↓</span>
                  <T k="publications.downloadPdf" />
                </PdfLink>
              ) : (
                <p>
                  <T k="publications.pdfUnavailable" />
                </p>
              )}
              {size && (
                <p className="publication-detail__size">
                  <T k="publications.pdfFormat" values={{ size }} />
                </p>
              )}
              <dl className="publication-facts">
                {data.type && (
                  <>
                    <dt>
                      <T k="publications.filters.category" />
                    </dt>
                    <dd>
                      <T k={`publications.types.${data.type}`} />
                    </dd>
                  </>
                )}
                {data.doi && (
                  <>
                    <dt>DOI</dt>
                    <dd>
                      <a
                        href={doiHref(data.doi)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${data.doi} ${t('publications.newTab')}`}
                      >
                        {data.doi}
                      </a>
                    </dd>
                  </>
                )}
                {data.license && (
                  <>
                    <dt>
                      <T k="publications.license" />
                    </dt>
                    <dd lang={contentLocale}>{data.license}</dd>
                  </>
                )}
              </dl>
            </aside>
          </div>

          <p>
            <Link to={listPath} className="link-arrow">
              <T k="publications.backToList" />
            </Link>
          </p>
        </article>
      )}
    </div>
  )
}
