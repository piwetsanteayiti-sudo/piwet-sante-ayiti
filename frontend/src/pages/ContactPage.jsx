import { Link, useOutletContext, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Breadcrumb } from '../components/Breadcrumb.jsx'
import { SocialLinks } from '../components/SocialLinks.jsx'
import { ContactForm } from '../components/contact/ContactForm.jsx'
import '../components/contact/contact.css'
import { FounderPortrait } from '../components/institution/FounderCard.jsx'
import { contentLang } from '../components/institution/content-lang.js'
import '../components/institution/institution.css'
import { DEFAULT_CONTACT, isLocale, localizedPath, telHref } from '../config/site.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchFounder } from '../services/api/content.js'

/**
 * Contact (cahier § 9.3, 9.4 ; maquette partenariats-contact) : formulaire,
 * coordonnées et réseaux (paramètres du site, repli statique), et bloc
 * fondateur. Les coordonnées viennent du gabarit public (useOutletContext).
 */
export default function ContactPage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const { settings } = useOutletContext() ?? {}
  const email = settings?.email ?? DEFAULT_CONTACT.email
  const phones = settings?.phones ?? DEFAULT_CONTACT.phones
  const founder = useApiResource((signal) => fetchFounder(locale, { signal }), [locale])

  const crumbs = [{ label: <T k="nav.home" />, to: localizedPath(locale) }, { label: <T k="nav.contact" /> }]

  return (
    <div className="container page">
      <title>{`${t('nav.contact')} | PIWÈT SANTE AYITI`}</title>
      <meta name="description" content={t('contact.lead')} />
      <Breadcrumb items={crumbs} />
      <h1>
        <T k="nav.contact" />
      </h1>
      <p className="section__lead">
        <T k="contact.lead" />
      </p>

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

          <section className="contact-panel" aria-labelledby="contact-founder-title">
            <h2 id="contact-founder-title">
              <T k="footer.founder" />
            </h2>
            {founder.status === 'success' ? (
              <div className="contact-founder" lang={contentLang(founder.data, locale)}>
                <FounderPortrait fullName={founder.data.fullName} />
                <div>
                  <p className="contact-founder__name">{founder.data.fullName}</p>
                  <p>{founder.data.role}</p>
                  <Link to={localizedPath(locale, 'fondateur')} className="link-arrow">
                    <T k="founder.profileLink" />
                  </Link>
                </div>
              </div>
            ) : (
              <Link to={localizedPath(locale, 'fondateur')} className="link-arrow">
                <T k="footer.founderLink" />
              </Link>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
