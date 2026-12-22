import { Link } from 'react-router'
import { localizedPath } from '../../config/site.js'
import { T } from '../../i18n/T.jsx'
import '../institution/institution.css'
import { NewsCard } from './NewsCard.jsx'
import './news.css'

/** Nombre d'actualités récentes sur l'accueil. */
export const RECENT_NEWS_COUNT = 3

/**
 * « Actualités récentes » (cahier § 10.1, accueil) : les trois dernières
 * actualités publiées. Section absente tant qu'aucune actualité n'est
 * publiée, en cours de chargement ou si l'API ne répond pas (contenu
 * secondaire : aucune actualité fictive, § 22).
 * `resource` est le résultat de useApiResource(fetchNewsList…).
 */
export function RecentNews({ id, locale, resource, tinted = false }) {
  if (resource.status !== 'success' || resource.data.items.length === 0) return null
  return (
    <section className={`section${tinted ? ' section--tinted' : ''}`} aria-labelledby={id}>
      <div className="container">
        <div className="section__header">
          <h2 id={id}>
            <T k="home.news.title" />
          </h2>
          <Link to={localizedPath(locale, 'actualites')} className="link-arrow">
            <T k="home.news.link" />
          </Link>
        </div>
        <ul className="card-grid card-grid--3 news-grid">
          {resource.data.items.map((item) => (
            <NewsCard
              key={item.slug}
              item={item}
              href={localizedPath(locale, `actualites/${item.slug}`)}
              pageLocale={locale}
              headingLevel={3}
            />
          ))}
        </ul>
      </div>
    </section>
  )
}
