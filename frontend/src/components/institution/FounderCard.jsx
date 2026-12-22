import { useTranslation } from 'react-i18next'
import portrait320 from '../../assets/fondateur-portrait-320.webp'
import portrait640 from '../../assets/fondateur-portrait-640.webp'
import './institution.css'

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
