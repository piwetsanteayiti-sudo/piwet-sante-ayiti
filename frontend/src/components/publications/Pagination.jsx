import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import { filtersToSearch, pageNumbers } from './publication-filters.js'

/**
 * Pagination (maquette) : « Précédent », numéros, « Suivant ». Sert au
 * catalogue des publications et à la liste des actualités (`labelKey`).
 */
export function Pagination({ filters, page, totalPages, labelKey = 'publications.pagination.label' }) {
  const { t } = useTranslation()
  if (totalPages <= 1) return null
  const to = (p) => ({ search: filtersToSearch({ ...filters, page: p }) })

  const step = (target, key, enabled) =>
    enabled ? (
      <Link to={to(target)} className="pagination__step">
        <T k={key} />
      </Link>
    ) : (
      <span className="pagination__step" aria-disabled="true">
        <T k={key} />
      </span>
    )

  return (
    <nav className="pagination" aria-label={t(labelKey)}>
      <ul>
        <li>{step(page - 1, 'publications.pagination.previous', page > 1)}</li>
        {pageNumbers(page, totalPages).map((p, i) =>
          p === '…' ? (
            <li key={`gap-${i}`} aria-hidden="true" className="pagination__gap">
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                to={to(p)}
                className="pagination__page"
                aria-current={p === page ? 'page' : undefined}
                aria-label={t('publications.pagination.page', { page: p })}
              >
                {p}
              </Link>
            </li>
          ),
        )}
        <li>{step(page + 1, 'publications.pagination.next', page < totalPages)}</li>
      </ul>
    </nav>
  )
}
