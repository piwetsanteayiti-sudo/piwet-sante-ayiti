import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import { filtersToSearch } from './publication-filters.js'

/**
 * Recherche libre (titre, auteurs, mots-clés). Sans JavaScript, le
 * formulaire GET garde la catégorie et l'année (champs cachés) ; avec
 * JavaScript, la navigation reste dans l'application et revient à la page 1.
 */
export function PublicationSearch({ filters }) {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const onSubmit = (event) => {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim().slice(0, 100)
    navigate({ search: filtersToSearch({ ...filters, q, page: 1 }) }, { preventScrollReset: true })
  }

  return (
    <form
      role="search"
      aria-label={t('publications.search.label')}
      method="get"
      className="publication-search"
      onSubmit={onSubmit}
    >
      <label htmlFor="publication-search-q" className="visually-hidden">
        <T k="publications.search.label" />
      </label>
      <input
        id="publication-search-q"
        key={filters.q}
        type="search"
        name="q"
        defaultValue={filters.q}
        maxLength={100}
        placeholder={t('publications.search.placeholder')}
        autoComplete="off"
      />
      {filters.category && <input type="hidden" name="category" value={filters.category} />}
      {filters.year && <input type="hidden" name="year" value={filters.year} />}
      <button type="submit" className="publication-search__submit">
        <T k="publications.search.submit" />
      </button>
    </form>
  )
}
