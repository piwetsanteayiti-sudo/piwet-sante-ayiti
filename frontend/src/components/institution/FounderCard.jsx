import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import portrait320 from '../../assets/fondateur-portrait-320.webp'
import portrait640 from '../../assets/fondateur-portrait-640.webp'
import { T } from '../../i18n/T.jsx'
import { contentLang } from './content-lang.js'
import './institution.css'

/**
 * Bloc fondateur (accueil § 5.1, À propos § 6.1) : portrait officiel, nom, fonction, formation, courte biographie et lien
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

/**
 * Portrait officiel du fondateur (photo fournie par l'institution le
 * 21/12/2026), carré à coins arrondis comme sur la maquette. Fichier du
 * site, sans métadonnées ; quand le module Médias servira un portrait par
 * l'API (portrait_id), celui-ci le remplacera.
 */
export function FounderPortrait({ fullName }) {
  const { t } = useTranslation()
  return (
    <img
      className="founder-portrait"
      src={portrait320}
      srcSet={`${portrait320} 320w, ${portrait640} 640w`}
      sizes="10rem"
      width="320"
      height="320"
      alt={t('founder.portraitAlt', { name: fullName })}
      decoding="async"
    />
  )
}
