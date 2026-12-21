import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { isLocale, localizedPath } from '../config/site.js'
import { T } from '../i18n/T.jsx'

/** Contenu de la page 404, réutilisé pour une langue inconnue. */
export function NotFoundContent({ locale }) {
  const { t } = useTranslation()
  return (
    <div className="container page">
      <title>{`${t('notFound.title')} | PIWÈT SANTE AYITI`}</title>
      <meta name="robots" content="noindex" />
      <h1>
        <T k="notFound.title" />
      </h1>
      <p>
        <T k="notFound.text" />
      </p>
      <p>
        <Link to={localizedPath(locale)} className="button-cta">
          <T k="notFound.backHome" />
        </Link>
      </p>
    </div>
  )
}

export default function NotFoundPage() {
  const { lang } = useParams()
  return <NotFoundContent locale={isLocale(lang) ? lang : 'fr'} />
}
