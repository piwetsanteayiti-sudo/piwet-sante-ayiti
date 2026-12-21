import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { localizedPath } from '../config/site.js'
import { Breadcrumb } from './Breadcrumb.jsx'
import { T } from '../i18n/T.jsx'

/**
 * Page temporaire (M0) : titre, fil d'Ariane et mention « en préparation ».
 * Chaque module remplace la page par son contenu réel (M1 à M6).
 * parent : { key, path } pour les pages de détail (ex. publications).
 */
export function PagePlaceholder({ pageKey, parent }) {
  const { t } = useTranslation()
  const { lang } = useParams()
  const title = t(`nav.${pageKey}`)
  const isHome = pageKey === 'home'

  const crumbs = [
    { label: <T k="nav.home" />, to: localizedPath(lang) },
    ...(parent
      ? [{ label: <T k={`nav.${parent.key}`} />, to: localizedPath(lang, parent.path) }]
      : []),
    { label: <T k={`nav.${pageKey}`} /> },
  ]

  return (
    <div className="container page">
      <title>{`${title} | PIWÈT SANTE AYITI`}</title>
      {!isHome && <Breadcrumb items={crumbs} />}
      <h1>
        <T k={`nav.${pageKey}`} />
      </h1>
      <p>
        <T k="page.placeholder" />
      </p>
    </div>
  )
}
