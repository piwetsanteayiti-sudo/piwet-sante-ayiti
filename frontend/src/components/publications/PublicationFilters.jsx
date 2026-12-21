import { Link } from 'react-router'
import { T } from '../../i18n/T.jsx'
import { PUBLICATION_TYPES } from '../../services/api/content.js'
import { filtersToSearch } from './publication-filters.js'

/**
 * Filtres du catalogue (maquette, colonne de gauche) : catégories et années
 * avec le nombre de publications publiées. Ce sont des liens (?category=,
 * ?year=) : ils fonctionnent aussi sans JavaScript et se partagent ; le
 * filtre actif est signalé par aria-current.
 */
export function PublicationFilters({ filters, facets }) {
  const option = (key, label, count, next, active) => (
    <li key={key}>
      <Link
        to={{ search: filtersToSearch({ ...filters, ...next, page: 1 }) }}
        className="publication-filters__option"
        aria-current={active ? 'true' : undefined}
        preventScrollReset
      >
        <span>{label}</span>
        <span className="publication-filters__count">({count})</span>
      </Link>
    </li>
  )
  const countOf = (type) => facets.categories.find((c) => c.value === type)?.total ?? 0

  return (
    <aside className="publication-filters" aria-labelledby="publication-filters-title">
      <h2 id="publication-filters-title" className="publication-filters__title">
        <T k="publications.filters.title" />
      </h2>

      <h3 id="publication-filters-category" className="publication-filters__group">
        <T k="publications.filters.category" />
      </h3>
      <ul aria-labelledby="publication-filters-category">
        {option('all', <T k="publications.filters.allCategories" />, facets.total, { category: null }, !filters.category)}
        {PUBLICATION_TYPES.map((type) =>
          option(type, <T k={`publications.types.${type}`} />, countOf(type), { category: type }, filters.category === type),
        )}
      </ul>

      <h3 id="publication-filters-year" className="publication-filters__group">
        <T k="publications.filters.year" />
      </h3>
      <ul aria-labelledby="publication-filters-year">
        {option('all', <T k="publications.filters.allYears" />, facets.total, { year: null }, !filters.year)}
        {facets.years.map(({ value, total }) => option(value, value, total, { year: value }, filters.year === value))}
      </ul>

      <Link to={{ search: '' }} className="publication-filters__reset" preventScrollReset>
        <span className="publication-glyph" aria-hidden="true">↻</span>
        <T k="publications.filters.reset" />
      </Link>
    </aside>
  )
}
