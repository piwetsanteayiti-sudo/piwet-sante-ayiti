import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { isLocale, localizedPath } from '../../config/site.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { T } from '../../i18n/T.jsx'
import { EmptyState, ErrorState, LoadingState } from '../AsyncState.jsx'
import { Breadcrumb } from '../Breadcrumb.jsx'
import { PageBanner } from '../PageBanner.jsx'
import { RichText } from '../RichText.jsx'
import { contentLang } from '../institution/content-lang.js'
import '../institution/institution.css'
import { CatalogCard } from './CatalogCard.jsx'
import { CatalogIcon } from './CatalogIcon.jsx'
import { CATALOG_KINDS, cardNumber } from './catalog-kinds.js'
import './catalog.css'
import { PageMeta } from '../seo/PageMeta.jsx'

const isEmptyList = (items) => items.length === 0

function usePageLocale() {
  const { lang } = useParams()
  return isLocale(lang) ? lang : 'fr'
}

/**
 * Liste d'un catalogue (/expertise, /services) : grille de cartes de 3
 * colonnes (ordinateur), 2 (tablette), 1 (mobile), dans l'ordre éditorial.
 */
export function CatalogListPage({ kind, initial = null }) {
  const config = CATALOG_KINDS[kind]
  const { t } = useTranslation()
  const locale = usePageLocale()
  const list = useApiResource((signal) => config.fetchList(locale, { signal }), [kind, locale], {
    isEmpty: isEmptyList,
    initial,
  })

  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k={`nav.${config.navKey}`} /> }]

  return (
    <>
      <PageMeta title={t(`nav.${config.navKey}`)} description={config.hasLead ? t(`${config.i18n}.lead`) : undefined} />
      <PageBanner
        id={`${kind}-title`}
        crumbs={crumbs}
        title={<T k={`nav.${config.navKey}`} />}
        lead={config.hasLead ? <T k={`${config.i18n}.lead`} /> : null}
      />
      <div className="container page">
        {list.status === 'loading' && <LoadingState />}
        {list.status === 'error' && <ErrorState onRetry={list.retry} />}
        {(list.status === 'empty' || list.status === 'not-found') && <EmptyState messageKey={`${config.i18n}.empty`} />}
        {list.status === 'success' && (
          <ul className="card-grid card-grid--3 catalog-grid">
            {list.data.map((entry, index) => (
              <CatalogCard
                key={entry.slug}
                entry={entry}
                href={localizedPath(locale, `${config.path}/${entry.slug}`)}
                pageLocale={locale}
                number={config.numbered ? cardNumber(index) : undefined}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

/**
 * Fiche détaillée (/expertise/:slug, /services/:slug) : fil d'Ariane,
 * description courte, description détaillée si fournie (texte riche assaini)
 * et appel à l'action vers le contact (§ 10.3).
 */
export function CatalogDetailPage({ kind, initial = null }) {
  const config = CATALOG_KINDS[kind]
  const { t } = useTranslation()
  const locale = usePageLocale()
  const { slug } = useParams()
  const item = useApiResource((signal) => config.fetchItem(slug, locale, { signal }), [kind, slug, locale], { initial })

  const data = item.status === 'success' ? item.data : null
  const lang = contentLang(data, locale)
  const listPath = localizedPath(locale, config.path)
  const crumbs = [
    { label: <T k="nav.home" />, to: localizedPath(locale) },
    { label: <T k={`nav.${config.navKey}`} />, to: listPath },
    { label: data ? <span lang={lang}>{data.label}</span> : <T k={`nav.${config.detailNavKey}`} /> },
  ]
  const pageTitle = data?.seoTitle ?? data?.label ?? t(`nav.${config.detailNavKey}`)
  const description = data?.seoDescription ?? data?.shortDescription

  return (
    <div className="container page">
      <PageMeta title={pageTitle} description={description} noindex={item.status === 'not-found'} />
      <Breadcrumb items={crumbs} />

      {item.status === 'loading' && <LoadingState />}
      {item.status === 'error' && <ErrorState onRetry={item.retry} />}
      {(item.status === 'not-found' || item.status === 'empty') && (
        <>
          <h1>
            <T k={`nav.${config.detailNavKey}`} />
          </h1>
          <EmptyState messageKey={`${config.i18n}.notFound`}>
            <Link to={listPath} className="link-arrow">
              <T k={`${config.i18n}.backToList`} />
            </Link>
          </EmptyState>
        </>
      )}

      {data && (
        <>
          <article className="catalog-detail">
            <header className="catalog-detail__header">
              <CatalogIcon name={data.icon} size={56} tile />
              <h1 lang={lang}>{data.label}</h1>
            </header>
            {data.shortDescription && (
              <p className="catalog-detail__lead" lang={lang}>
                {data.shortDescription}
              </p>
            )}
            <RichText html={data.description} className="rich-text" lang={lang} />
          </article>

          <section className="catalog-cta" aria-labelledby="catalog-cta-title">
            <h2 id="catalog-cta-title">
              <T k={`${config.i18n}.ctaTitle`} />
            </h2>
            <p>
              <T k="catalog.ctaText" />
            </p>
            <Link to={localizedPath(locale, 'contact')} className="button-cta">
              <T k="header.contactCta" />
            </Link>
          </section>

          <p>
            <Link to={listPath} className="link-arrow">
              <T k={`${config.i18n}.backToList`} />
            </Link>
          </p>
        </>
      )}
    </div>
  )
}
