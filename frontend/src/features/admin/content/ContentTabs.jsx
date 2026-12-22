import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { resourcesInGroup } from './resources.js'

/** Onglets des contenus d'un même groupe du menu (ex. valeurs, gouvernance, fondateur). */
export function ContentTabs({ resource }) {
  const { t } = useTranslation()
  const siblings = resourcesInGroup(resource.group)
  if (siblings.length < 2) return null
  return (
    <nav className="admin-tabs" aria-label={t(`nav.${resource.group}`)}>
      {siblings.map((sibling) => (
        <NavLink key={sibling.key} to={`/admin/${sibling.path}`}>
          {t(`contentTypes.${sibling.key}`)}
        </NavLink>
      ))}
    </nav>
  )
}

export function StatusBadge({ status }) {
  const { t } = useTranslation()
  return <span className={`admin-badge admin-badge--${status}`}>{t(`status.${status}`)}</span>
}
