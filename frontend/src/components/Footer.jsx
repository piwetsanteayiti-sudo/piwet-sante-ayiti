import { useSyncExternalStore } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { DEFAULT_CONTACT, SITEMAP_PAGE_PATH, localizedPath, telHref } from '../config/site.js'
import { LanguageSwitcher } from './LanguageSwitcher.jsx'
import { navigationHref, staticNavigation, usefulLinks } from './navigation.js'
import { NewsletterTeaser } from './newsletter/NewsletterTeaser.jsx'
import { SocialLinks } from './SocialLinks.jsx'
import { T } from '../i18n/T.jsx'
import logo200 from '../assets/piwet-sante-ayiti-logo-blanc-200.png'
import logo400 from '../assets/piwet-sante-ayiti-logo-blanc-400.png'
import './Footer.css'

const BUILD_YEAR = Number(import.meta.env.VITE_BUILD_YEAR) || new Date().getFullYear()
const noSubscription = () => () => {}
const browserYear = () => new Date().getFullYear()
const buildYear = () => BUILD_YEAR

/**
 * Année du copyright : celle du build dans le HTML pré-rendu et pendant
 * l'hydratation (aucun écart), puis celle du navigateur : l'année reste à
 * jour même si le site n'est pas reconstruit.
 */
function useCurrentYear() {
  return useSyncExternalStore(noSubscription, browserYear, buildYear)
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        d="M6.6 3.5h2.6l1.4 4.2-2 1.4a12 12 0 0 0 6.3 6.3l1.4-2 4.2 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Pied de page (§ 4.4, maquette p. 2, 4 et 9, WF-01) : institution (logo PNG
 * blanc, signature, présentation), liens utiles sur deux colonnes, nos
 * coordonnées (e-mail, téléphones, réseaux sociaux), infolettre ; barre basse
 * (copyright, plan du site, langues). 4 blocs ≥ 1024 px, 2 × 2 en tablette,
 * empilés sur mobile. Le logo est la version blanche du logo officiel : les
 * éléments roses ne sont jamais posés sur le vert (§ 18.2).
 *
 * Décisions du 22/12/2026 (refonte UX/UI, étape 3) : 4e bloc « Infolettre »
 * (maquette) au lieu de « Fondateur » (§ 4.4), le fondateur restant dans les
 * liens utiles ; titre « Nos coordonnées » (pas de doublon avec « Contact ») ;
 * liens légaux : plan du site seulement, mentions légales et confidentialité
 * ajoutées quand leurs textes seront validés (§ 22).
 */
export function Footer({ locale, navigation, settings }) {
  const { t } = useTranslation()
  const year = useCurrentYear()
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
          <p className="footer-signature">
            <T k="header.signature" />
          </p>
          <p className="footer-description">
            <T k="footer.description" />
          </p>
        </section>

        <section aria-labelledby="footer-links">
          <h2 id="footer-links">
            <T k="footer.usefulLinks" />
          </h2>
          <ul className="footer-links">
            {usefulLinks(items).map((item) => (
              <li key={item.route}>
                <Link to={navigationHref(locale, item.route)}>
                  <span lang={item.locale && item.locale !== locale ? item.locale : undefined}>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="footer-contact">
          <h2 id="footer-contact">
            <T k="contact.detailsTitle" />
          </h2>
          <address>
            <p className="footer-contact-line">
              <MailIcon />
              <span className="visually-hidden">
                <T k="footer.email" /> :{' '}
              </span>
              <a href={`mailto:${email}`}>{email}</a>
            </p>
            {phones.map((phone) => (
              <p key={phone} className="footer-contact-line">
                <PhoneIcon />
                <span className="visually-hidden">
                  <T k="footer.phone" /> :{' '}
                </span>
                <a href={telHref(phone)}>{phone}</a>
              </p>
            ))}
          </address>
          <SocialLinks links={settings?.socialLinks} className="footer-social" />
        </section>

        <NewsletterTeaser
          enabled={settings?.newsletterEnabled === true}
          locale={locale}
          headingId="footer-newsletter"
        />
      </div>

      <div className="footer-bottom">
        <div className="container footer-bottom-inner">
          <p>
            © {year} PIWÈT SANTE AYITI. <T k="footer.rights" />
          </p>
          <ul className="footer-legal">
            <li>
              <Link to={localizedPath(locale, SITEMAP_PAGE_PATH)}>
                <T k="footer.sitemap" />
              </Link>
            </li>
          </ul>
          <LanguageSwitcher locale={locale} />
        </div>
      </div>
    </footer>
  )
}
