import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { isLocale, localizedPath } from '../config/site.js'

/** Contenu de la page 404, réutilisé pour une langue inconnue. */
export function NotFoundContent({ locale }) {
  const { t } = useTranslation()
  return (
    <div className="container page">
      <title>{`${t('notFound.title')} | PIWÈT SANTE AYITI`}</title>
      <meta name="robots" content="noindex" />
      <h1>{t('notFound.title')}</h1>
      <p>{t('notFound.text')}</p>
      <p>
        <Link to={localizedPath(locale)} className="button-cta">
          {t('notFound.backHome')}
        </Link>
      </p>
    </div>
  )
}

export default function NotFoundPage() {
  const { lang } = useParams()
  return <NotFoundContent locale={isLocale(lang) ? lang : 'fr'} />
}
