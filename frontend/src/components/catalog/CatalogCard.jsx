import { Link } from 'react-router'
import { T } from '../../i18n/T.jsx'
import { contentLang } from '../institution/content-lang.js'
import { CatalogIcon } from './CatalogIcon.jsx'

/**
 * Carte d'un domaine ou d'un service (§ 7.3) : icône homogène, nom,
 * description courte et « En savoir plus ». Toute la carte est cliquable
 * (le lien du titre la recouvre) avec un seul arrêt de tabulation ; le
 * focus clavier est visible sur la carte entière (institution.css).
 * « En savoir plus » est un repère visuel : le nom du lien est le titre.
 * Maquette PDF (refonte UX/UI, étape 5) : « En savoir plus › » en bouton
 * rose ; carte compacte (accueil) en ligne, avec un chevron décoratif.
 */
export function CatalogCard({ entry, href, pageLocale, number, headingLevel = 2, compact = false }) {
  const Heading = `h${headingLevel}`
  const lang = contentLang(entry, pageLocale)
  return (
    <li className={`card card--link catalog-card${compact ? ' catalog-card--compact' : ''}`}>
      <div className="catalog-card__top">
        <CatalogIcon name={entry.icon} size={compact ? 32 : 40} tile />
        {number && (
          <span className="catalog-card__number" aria-hidden="true">
            {number}
          </span>
        )}
      </div>
      <Heading className="catalog-card__title" lang={lang}>
        <Link to={href}>{entry.label}</Link>
      </Heading>
      {entry.shortDescription && <p lang={lang}>{entry.shortDescription}</p>}
      {compact && (
        <span className="catalog-card__chevron" aria-hidden="true">
          ›
        </span>
      )}
      {!compact && (
        <span className="catalog-card__more" aria-hidden="true">
          <T k="catalog.readMore" />
        </span>
      )}
    </li>
  )
}
