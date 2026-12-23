import { useOutletContext, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { PageBanner } from '../components/PageBanner.jsx'
import { SocialLinks } from '../components/SocialLinks.jsx'
import { ContactForm } from '../components/contact/ContactForm.jsx'
import '../components/contact/contact.css'
import { DEFAULT_CONTACT, isLocale, localizedPath, telHref } from '../config/site.js'
import { T } from '../i18n/T.jsx'
import { PageMeta } from '../components/seo/PageMeta.jsx'

/**
 * Contact (cahier § 9.3, 9.4 ; maquette partenariats-contact) : formulaire,
 * coordonnées et réseaux (paramètres du site, repli statique). Les
 * coordonnées viennent du gabarit public (useOutletContext). Le profil du
 * fondateur n'est présenté que sur sa page dédiée (décision du 22/12/2026).
 */
export default function ContactPage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const { settings } = useOutletContext() ?? {}
  const email = settings?.email ?? DEFAULT_CONTACT.email
  const phones = settings?.phones ?? DEFAULT_CONTACT.phones

  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="nav.contact" /> }]

  return (
    <>
      <PageMeta title={t('nav.contact')} description={t('contact.lead')} />
      <PageBanner id="contact-title" crumbs={crumbs} title={<T k="nav.contact" />} lead={<T k="contact.lead" />} />
      <div className="container page">
        <div className="contact-layout">
          <section className="contact-panel" aria-labelledby="contact-form-title">
            <h2 id="contact-form-title">
              <T k="contact.formTitle" />
            </h2>
            <p>
              <T k="contact.formIntro" />
            </p>
            <ContactForm locale={locale} />
          </section>

          <div className="contact-aside">
            <section className="contact-panel" aria-labelledby="contact-details-title">
              <h2 id="contact-details-title">
                <T k="contact.detailsTitle" />
              </h2>
              <address className="contact-details">
                <h3>
                  <T k="contact.emailLabel" />
                </h3>
                <p>
                  <a href={`mailto:${email}`}>{email}</a>
                </p>
                <h3>
                  <T k="contact.phonesLabel" />
                </h3>
                {phones.map((phone) => (
                  <p key={phone}>
                    <a href={telHref(phone)}>{phone}</a>
                  </p>
                ))}
              </address>
              {settings?.socialLinks?.length > 0 && (
                <div className="contact-social">
                  <h3>
                    <T k="contact.socialLabel" />
                  </h3>
                  <SocialLinks links={settings.socialLinks} />
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </>
  )
}
