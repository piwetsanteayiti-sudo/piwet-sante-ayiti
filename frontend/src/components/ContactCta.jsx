import { useId } from 'react'
import { Link } from 'react-router'
import { localizedPath } from '../config/site.js'
import { T } from '../i18n/T.jsx'
import './ContactCta.css'

/**
 * Appel à l'action final vers le contact (cahier § 10.4 : « chaque page de
 * destination se termine par un appel à l'action pertinent »). Titre propre à
 * la page (titleKey) ; texte et bouton communs.
 */
export function ContactCta({ locale, titleKey = 'contactCta.title' }) {
  const titleId = useId()
  return (
    <section className="contact-cta" aria-labelledby={titleId}>
      <h2 id={titleId}>
        <T k={titleKey} />
      </h2>
      <p>
        <T k="catalog.ctaText" />
      </p>
      <Link to={localizedPath(locale, 'contact')} className="button-cta">
        <T k="header.contactCta" />
      </Link>
    </section>
  )
}
