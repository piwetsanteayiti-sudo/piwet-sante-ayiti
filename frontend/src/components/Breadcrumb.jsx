import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import './Breadcrumb.css'

/**
 * Fil d'Ariane réutilisable (§ 10.4) pour les pages internes.
 * items : [{ label, to? }] (label : texte ou nœud React) ; le dernier
 * élément est la page courante.
 */
export function Breadcrumb({ items }) {
  const { t } = useTranslation()
  if (!items?.length) return null

  return (
    <nav className="breadcrumb" aria-label={t('breadcrumb.label')}>
      <ol>
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1
          return (
            <li key={index}>
              {isCurrent || !item.to ? (
                <span aria-current={isCurrent ? 'page' : undefined}>{item.label}</span>
              ) : (
                <Link to={item.to}>{item.label}</Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
