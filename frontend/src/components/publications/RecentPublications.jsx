import { Link } from 'react-router'
import { localizedPath } from '../../config/site.js'
import { T } from '../../i18n/T.jsx'
import { EmptyState, ErrorState, LoadingState } from '../AsyncState.jsx'
import '../institution/institution.css'
import { PublicationCard } from './PublicationCard.jsx'
import './publications.css'

/** Nombre de publications récentes (accueil, page Recherche). */
export const RECENT_COUNT = 3

/**
 * Publications récentes (accueil § 5.1, page Recherche) : les dernières
 * publications publiées, ou un état vide (aucune donnée fictive, § 5.3).
 * `resource` est le résultat de useApiResource(fetchPublications…).
 * `aside` : bloc affiché à droite sur ordinateur (accueil : carte
 * partenariats, maquette PDF), sous la liste ailleurs.
 */
export function RecentPublications({ id, locale, resource, tinted = false, aside = null }) {
  const list = (
    <section className={aside ? 'recent-publications' : `section${tinted ? ' section--tinted' : ''}`} aria-labelledby={id}>
      <div className={aside ? undefined : 'container'}>
        <div className="section__header">
          <h2 id={id}>
            <T k="home.publications.title" />
          </h2>
          <Link to={localizedPath(locale, 'publications')} className="link-arrow">
            <T k="home.publications.link" />
          </Link>
        </div>
        {resource.status === 'loading' && <LoadingState />}
        {resource.status === 'error' && <ErrorState onRetry={resource.retry} />}
        {(resource.status === 'not-found' || resource.status === 'empty') && (
          <EmptyState messageKey="home.publications.empty" />
        )}
        {resource.status === 'success' && (
          <ul className="card-grid card-grid--3 publication-grid">
            {resource.data.items.map((item) => (
              <PublicationCard
                key={item.slug}
                item={item}
                href={localizedPath(locale, `publications/${item.slug}`)}
                pageLocale={locale}
                headingLevel={3}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
  if (!aside) return list
  return (
    <div className={`section${tinted ? ' section--tinted' : ''}`}>
      <div className="container recent-with-aside">
        {list}
        {aside}
      </div>
    </div>
  )
}
