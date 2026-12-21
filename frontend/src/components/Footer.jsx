import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { DEFAULT_CONTACT, localizedPath, telHref } from '../config/site.js'
import { LanguageSwitcher } from './LanguageSwitcher.jsx'
import { navigationHref, staticNavigation } from './navigation.js'
import { SocialLinks } from './SocialLinks.jsx'
import { T } from '../i18n/T.jsx'
import logo200 from '../assets/piwet-sante-ayiti-logo-blanc-200.png'
import logo400 from '../assets/piwet-sante-ayiti-logo-blanc-400.png'
import './Footer.css'

/** Année du copyright, calculée au chargement du module (build ou navigateur). */
const COPYRIGHT_YEAR = new Date().getFullYear()

/** Signature de la marque, en créole dans toutes les langues (texte du logo). */
const SIGNATURE = 'Pou yon sistèm sante pi efikas, ekitab ak dirab.'

/**
 * Pied de page (§ 4.4), disposition de la maquette (accueil-desktop.html) :
 * institution (logo PNG blanc, signature, présentation), liens utiles sur deux
 * colonnes, coordonnées, fondateur ; barre inférieure (copyright, langues).
 * Le logo est la version blanche du logo officiel : les éléments roses ne
 * sont jamais posés sur le vert (§ 18.2). Le bloc « Restez informé(e) » de la
 * maquette (infolettre) et les liens légaux viendront avec M8 et § 22.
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
          <h2 id="footer-institution" className="visually-hidden">PIWÈT SANTE AYITI</h2>
          <Link to={localizedPath(locale)} className="footer-logo" aria-label={t('header.homeLink')}>
            <img
              src={logo200}
              srcSet={`${logo200} 200w, ${logo400} 400w`}
              sizes="180px"
              width="180"
              height="60"
              alt="PIWÈT SANTE AYITI"
              loading="lazy"
              decoding="async"
            />
          </Link>
          <p className="footer-signature" lang={locale === 'ht' ? undefined : 'ht'}>
            {SIGNATURE}
          </p>
          <p className="footer-description">
            <T k="footer.description" />
          </p>
          <SocialLinks links={settings?.socialLinks} className="footer-social" />
        </section>

        <section aria-labelledby="footer-links">
          <h2 id="footer-links"><T k="footer.usefulLinks" /></h2>
          <ul className="footer-links">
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
              <span className="visually-hidden">
                <T k="footer.email" /> :{' '}
              </span>
              <a href={`mailto:${email}`}>{email}</a>
            </p>
            {phones.map((phone) => (
              <p key={phone}>
                <span className="visually-hidden">
                  <T k="footer.phone" /> :{' '}
                </span>
                <a href={telHref(phone)}>{phone}</a>
              </p>
            ))}
          </address>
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
