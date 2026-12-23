import { useEffect, useMemo } from 'react'
import { Outlet, useLocation, useParams } from 'react-router'
import { I18nextProvider } from 'react-i18next'
import { Footer } from '../components/Footer.jsx'
import { Header } from '../components/Header.jsx'
import { normalizePath, switchLocalePath } from '../components/navigation.js'
import { LOCALE_STORAGE_KEY, LOCALES, SITE_URL, isLocale } from '../config/site.js'
import { useSiteData } from '../hooks/useSiteData.js'
import i18n from '../i18n/index.js'
import { NotFoundContent } from '../pages/NotFoundPage.jsx'

/** Liens hreflang et canonical de la page courante (§ 18.4, décision B1). */
function AlternateLinks() {
  const pathname = normalizePath(useLocation().pathname)
  return (
    <>
      <link rel="canonical" href={`${SITE_URL}${pathname}`} />
      {LOCALES.map((code) => (
        <link
          key={code}
          rel="alternate"
          hrefLang={code}
          href={`${SITE_URL}${switchLocalePath(pathname, '', '', code)}`}
        />
      ))}
      <link rel="alternate" hrefLang="x-default" href={`${SITE_URL}/`} />
    </>
  )
}

/**
 * Gabarit public : langue issue de l'URL (/:lang), en-tête, contenu, pied de
 * page. Une langue inconnue affiche la page 404 dans la langue par défaut.
 */
export default function PublicLayout() {
  const { lang } = useParams()
  const valid = isLocale(lang)
  const locale = valid ? lang : 'fr'

  // Une instance i18n par langue, sans modifier l'instance globale pendant le
  // rendu (pré-rendu et navigation client produisent le même texte).
  const i18nForLocale = useMemo(() => i18n.cloneInstance({ lng: locale }), [locale])
  const { settings, navigation } = useSiteData(locale)

  // Persistance du choix de langue (§ 13.1).
  useEffect(() => {
    if (!valid) return
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    } catch {
      // Stockage indisponible (navigation privée) : sans conséquence.
    }
  }, [locale, valid])

  return (
    <I18nextProvider i18n={i18nForLocale}>
      {valid && <AlternateLinks />}
      <Header locale={locale} navigation={navigation} socialLinks={settings?.socialLinks} />
      <main id="contenu" tabIndex={-1}>
        {/* Paramètres du site et menu transmis aux pages (page Contact, plan du site). */}
        {valid ? <Outlet context={{ settings, navigation }} /> : <NotFoundContent locale={locale} />}
      </main>
      <Footer locale={locale} navigation={navigation} settings={settings} />
    </I18nextProvider>
  )
}
