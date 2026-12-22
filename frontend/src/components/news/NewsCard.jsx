import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import { contentLang } from '../institution/content-lang.js'
import { formatNewsDate, newsDateTime } from './news-format.js'

/** Icône « journal » décorative pour une actualité sans couverture (dessin intégré). */
export function NewsIcon({ size = 40 }) {
  return (
    <svg
      className="news-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 5h13v14H6a2 2 0 0 1-2-2V5Zm13 4h3v8a2 2 0 0 1-2 2M7 9h7M7 12h7M7 15h4" />
    </svg>
  )
}

/** Date de parution (texte de l'interface, fuseau d'Haïti). */
export function NewsDate({ iso, className = 'news-date' }) {
  const { t } = useTranslation()
  const label = formatNewsDate(iso, t)
  if (!label) return null
  return (
    <p className={className}>
      <time dateTime={newsDateTime(iso)}>{label}</time>
    </p>
  )
}

/**
 * Carte d'actualité : couverture (décorative, le titre suit), date, titre
 * (lien principal), résumé et « Lire la suite », dont le nom accessible
 * reprend le titre de l'actualité.
 */
export function NewsCard({ item, href, pageLocale, headingLevel = 2 }) {
  const { t } = useTranslation()
  const Heading = `h${headingLevel}`
  const lang = contentLang(item, pageLocale)
  return (
    <li className="card news-card">
      <div className="news-card__cover">
        {item.cover ? <img src={item.cover.url} alt="" loading="lazy" decoding="async" /> : <NewsIcon />}
      </div>
      <div className="news-card__body">
        <NewsDate iso={item.publishedAt} />
        <Heading className="news-card__title" lang={lang}>
          <Link to={href}>{item.title}</Link>
        </Heading>
        {item.summary && (
          <p className="news-card__summary" lang={lang}>
            {item.summary}
          </p>
        )}
        <Link to={href} className="link-arrow news-card__more" aria-label={t('news.readLabel', { title: item.title })}>
          <T k="news.readMore" />
        </Link>
      </div>
    </li>
  )
}
