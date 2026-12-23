import { Link, useOutletContext, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import { navigationHref, staticNavigation } from '../components/navigation.js'
import '../components/publications/publications.css'
import '../components/sitemap.css'
import { PageMeta } from '../components/seo/PageMeta.jsx'
import { isLocale, localizedPath } from '../config/site.js'
import { T } from '../i18n/T.jsx'

function Label({ item, locale }) {
  return <span lang={item.locale && item.locale !== locale ? item.locale : undefined}>{item.label}</span>
}

/**
 * Plan du site (barre basse du pied de page ; décision du 22/12/2026,
 * refonte UX/UI étape 3) : arbre du menu publié (API, sinon menu statique),
 * rubriques et pages. Contenu réel uniquement : aucune page à venir listée.
 */
export default function SitemapPage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const { navigation } = useOutletContext() ?? {}
  const items = navigation ?? staticNavigation(t)
  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="sitemapPage.title" /> }]

  return (
    <>
      <PageMeta title={t('sitemapPage.title')} description={t('sitemapPage.lead')} />
      <section className="page-intro" aria-labelledby="sitemap-title">
        <div className="container">
          <h1 id="sitemap-title">
            <T k="sitemapPage.title" />
          </h1>
          <p className="page-intro__lead">
            <T k="sitemapPage.lead" />
          </p>
        </div>
      </section>

      <div className="container page sitemap-page">
        <Breadcrumb items={crumbs} />
        <ul className="sitemap-tree">
          {items.map((item, index) => (
            <li key={item.route ?? `groupe-${index}`}>
              {item.route ? (
                <Link to={navigationHref(locale, item.route)}>
                  <Label item={item} locale={locale} />
                </Link>
              ) : (
                <span className="sitemap-tree__group">
                  <Label item={item} locale={locale} />
                </span>
              )}
              {item.children?.length > 0 && (
                <ul>
                  {item.children
                    .filter((child) => child.route)
                    .map((child) => (
                      <li key={child.route}>
                        <Link to={navigationHref(locale, child.route)}>
                          <Label item={child} locale={locale} />
                        </Link>
                      </li>
                    ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
