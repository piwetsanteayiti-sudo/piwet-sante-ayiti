import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import { contentLang } from '../institution/content-lang.js'
import { formatFileSize, formatPublicationDate } from './publication-format.js'

/** Fond de la vignette sans couverture, par catégorie (maquette). */
const TINTS = {
  'scientific-article': 'pink',
  'technical-report': 'green',
  study: 'gray',
  'policy-brief': 'pink',
  'guide-tool': 'green',
}

/** Icône « document » décorative (dessin intégré, aucun SVG venant de l'API). */
export function DocumentIcon({ size = 40 }) {
  return (
    <svg
      className="publication-icon"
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
      <path d="M6 3h8l4 4v14H6V3Zm8 0v4h4M9 12h6m-6 4h6" />
    </svg>
  )
}

/** Étiquette de catégorie (texte de l'interface, jamais de l'API). */
export function PublicationBadge({ type }) {
  if (!type) return null
  return (
    <span className={`publication-badge publication-badge--${TINTS[type]}`}>
      <T k={`publications.types.${type}`} />
    </span>
  )
}

/** « Mars 2025 · Équipe PIWÈT » : date (interface) et auteurs (contenu). */
export function PublicationMeta({ item, lang, className = 'publication-meta' }) {
  const { t } = useTranslation()
  const date = formatPublicationDate(item.publicationDate, t)
  if (!date && !item.authors) return null
  return (
    <p className={className}>
      {date && <time dateTime={item.publicationDate}>{date}</time>}
      {date && item.authors && ' · '}
      {item.authors && <span lang={lang}>{item.authors}</span>}
    </p>
  )
}

/**
 * Lien de téléchargement du PDF publié, dans un nouvel onglet. Son nom
 * accessible dit le titre, la taille et l'ouverture d'un onglet ; il contient
 * le libellé visible (« PDF », WCAG 2.5.3).
 */
export function PdfLink({ item, className, children }) {
  const { t, i18n } = useTranslation()
  if (!item.pdf) return null
  const size = formatFileSize(item.pdf.sizeBytes, t, i18n.language)
  const label = [t('publications.pdfLabel', { title: item.title }), size && `(${size})`, t('publications.newTab')]
    .filter(Boolean)
    .join(' ')
  return (
    <a
      href={item.pdf.url}
      className={className}
      target="_blank"
      rel="noopener noreferrer"
      type="application/pdf"
      aria-label={label}
    >
      {children}
    </a>
  )
}

/**
 * Carte du catalogue (maquette « Publications ») : vignette, catégorie, titre,
 * date et auteurs, boutons « Lire » et « PDF ». Le titre est le lien
 * principal ; « Lire » et « PDF » portent un nom complet pour les lecteurs
 * d'écran (titre de la publication).
 */
export function PublicationCard({ item, href, pageLocale, headingLevel = 2 }) {
  const { t } = useTranslation()
  const Heading = `h${headingLevel}`
  const lang = contentLang(item, pageLocale)
  const tint = TINTS[item.type] ?? 'gray'
  return (
    <li className="card publication-card">
      <div className={`publication-card__cover publication-card__cover--${tint}`}>
        {item.cover ? (
          <img src={item.cover.url} alt="" loading="lazy" decoding="async" />
        ) : (
          <DocumentIcon />
        )}
      </div>
      <div className="publication-card__body">
        <PublicationBadge type={item.type} />
        <Heading className="publication-card__title" lang={lang}>
          <Link to={href}>{item.title}</Link>
        </Heading>
        <PublicationMeta item={item} lang={lang} />
        <div className="publication-card__actions">
          <Link
            to={href}
            className="publication-button publication-button--read"
            aria-label={t('publications.readLabel', { title: item.title })}
          >
            <T k="publications.read" />
          </Link>
          <PdfLink item={item} className="publication-button publication-button--pdf">
            <span className="publication-glyph" aria-hidden="true">↓</span>
            {t('publications.pdf')}
          </PdfLink>
        </div>
      </div>
    </li>
  )
}
