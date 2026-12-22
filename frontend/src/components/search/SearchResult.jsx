import { Link } from 'react-router'
import { T } from '../../i18n/T.jsx'
import { contentLang } from '../institution/content-lang.js'
import { Highlight } from './Highlight.jsx'
import { resultPath } from './search-logic.js'

/**
 * Résultat (§ 10.2) : type de contenu, titre (lien vers la destination,
 * construite à partir du type et d'un slug vérifié) et extrait en texte brut.
 */
export function SearchResult({ result, q, pageLocale }) {
  const href = resultPath(pageLocale, result)
  if (!href) return null
  return (
    <li className="search-result" lang={contentLang(result, pageLocale)}>
      <span className={`search-result__type search-result__type--${result.type}`}>
        <T k={`search.badge.${result.type}`} />
      </span>
      <h2 className="search-result__title">
        <Link to={href}>
          <Highlight text={result.title} q={q} />
        </Link>
      </h2>
      {result.excerpt && (
        <p className="search-result__excerpt">
          <Highlight text={result.excerpt} q={q} />
        </p>
      )}
    </li>
  )
}
