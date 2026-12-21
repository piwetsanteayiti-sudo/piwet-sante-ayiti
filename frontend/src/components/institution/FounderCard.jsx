import { Link } from 'react-router'
import { T } from '../../i18n/T.jsx'
import { contentLang, initials } from './content-lang.js'
import './institution.css'

/**
 * Bloc fondateur (accueil § 5.1, À propos § 6.1) : visuel neutre (portrait
 * officiel à fournir), nom, fonction, formation, courte biographie et lien
 * vers le profil complet. headingLevel : 2 ou 3 selon la page.
 */
export function FounderCard({ founder, pageLocale, profileHref, headingLevel = 2 }) {
  const Heading = `h${headingLevel}`
  const lang = contentLang(founder, pageLocale)
  return (
    <article className="founder-card" lang={lang}>
      <FounderPortrait fullName={founder.fullName} />
      <div className="founder-card__body">
        <p className="founder-card__eyebrow">
          <T k="founder.eyebrow" />
        </p>
        <Heading className="founder-card__name">{founder.fullName}</Heading>
        <p className="founder-card__role">{founder.role}</p>
        {founder.education.length > 0 && (
          <>
            <p className="founder-card__label">
              <T k="founder.education" />
            </p>
            <ul className="founder-card__education">
              {founder.education.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        )}
        {founder.shortBio && <p>{founder.shortBio}</p>}
        {profileHref && (
          <Link to={profileHref} className="link-arrow">
            <T k="founder.profileLink" />
          </Link>
        )}
      </div>
    </article>
  )
}

/** Visuel neutre avec initiales tant que la photo officielle n'est pas fournie. */
export function FounderPortrait({ fullName }) {
  return (
    <div className="founder-portrait" aria-hidden="true">
      <span>{initials(fullName)}</span>
    </div>
  )
}
