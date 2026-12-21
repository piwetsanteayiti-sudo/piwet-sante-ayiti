import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { DEFAULT_CONTACT, localizedPath, telHref } from '../config/site.js'
import { LanguageSwitcher } from './LanguageSwitcher.jsx'
import { navigationHref, staticNavigation } from './navigation.js'
import { SocialLinks } from './SocialLinks.jsx'
import { T } from '../i18n/T.jsx'
import './Footer.css'

/** Année du copyright, calculée au chargement du module (build ou navigateur). */
const COPYRIGHT_YEAR = new Date().getFullYear()

/**
 * Pied de page (§ 4.4) : quatre blocs (institution, liens utiles, contact,
 * fondateur) et barre inférieure (copyright, sélecteur de langue). Les liens
 * légaux et l'inscription à l'infolettre viendront avec leurs contenus (§ 22, M8).
 */
export function Footer({ locale, navigation, settings }) {
  const { t } = useTranslation()
  const items = navigation ?? staticNavigation(t)
  const email = settings?.email ?? DEFAULT_CONTACT.email
  const phones = settings?.phones ?? DEFAULT_CONTACT.phones

  return (
    <footer className="site-footer">
      <div className="container footer-blocks">
        <section aria-labelledby="footer-institution">
          <h2 id="footer-institution">PIWÈT SANTE AYITI</h2>
          <p className="footer-tagline">Fòmasyon · Rechèch</p>
          <SocialLinks links={settings?.socialLinks} className="footer-social" />
        </section>

        <section aria-labelledby="footer-links">
          <h2 id="footer-links"><T k="footer.usefulLinks" /></h2>
          <ul>
            {items
              .filter((item) => item.route)
              .map((item) => (
                <li key={item.route}>
                  <Link to={navigationHref(locale, item.route)}>
                    <span lang={item.locale && item.locale !== locale ? item.locale : undefined}>
                      {item.label}
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>

        <section aria-labelledby="footer-contact">
          <h2 id="footer-contact"><T k="footer.contact" /></h2>
          <address>
            <p>
              <span className="footer-label">
                <T k="footer.email" /> :{' '}
              </span>
              <a href={`mailto:${email}`}>{email}</a>
            </p>
            {phones.map((phone) => (
              <p key={phone}>
                <span className="footer-label">
                  <T k="footer.phone" /> :{' '}
                </span>
                <a href={telHref(phone)}>{phone}</a>
              </p>
            ))}
          </address>
          <Link to={localizedPath(locale, 'contact')} className="button-cta footer-cta">
            <T k="header.contactCta" />
          </Link>
        </section>

        <section aria-labelledby="footer-founder">
          <h2 id="footer-founder"><T k="footer.founder" /></h2>
          <Link to={localizedPath(locale, 'fondateur')}><T k="footer.founderLink" /></Link>
        </section>
      </div>

      <div className="footer-bottom">
        <div className="container footer-bottom-inner">
          <p>
            © {COPYRIGHT_YEAR} PIWÈT SANTE AYITI. <T k="footer.rights" />
          </p>
          <LanguageSwitcher locale={locale} />
        </div>
      </div>
    </footer>
  )
}
