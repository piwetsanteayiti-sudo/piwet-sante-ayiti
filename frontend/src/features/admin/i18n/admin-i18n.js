import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import fr from './fr.json'
import ht from './ht.json'

/**
 * i18n de l'espace /admin : français et créole haïtien (M7). Instance
 * distincte de celle du site public : la langue de l'administration ne dépend
 * pas de l'URL et ne change pas celle du site. Une clé absente en créole se
 * replie sur le français.
 */
export const ADMIN_LOCALES = ['fr', 'ht']
export const ADMIN_DEFAULT_LOCALE = 'fr'
export const ADMIN_LOCALE_STORAGE_KEY = 'piwet.admin.locale'

/** Langue mémorisée (localStorage), sinon le français. */
export function storedAdminLocale() {
  try {
    const value = window.localStorage.getItem(ADMIN_LOCALE_STORAGE_KEY)
    return ADMIN_LOCALES.includes(value) ? value : ADMIN_DEFAULT_LOCALE
  } catch {
    return ADMIN_DEFAULT_LOCALE
  }
}

export function rememberAdminLocale(locale) {
  try {
    window.localStorage.setItem(ADMIN_LOCALE_STORAGE_KEY, locale)
  } catch {
    // Stockage indisponible (navigation privée stricte) : sans incidence.
  }
}

export function createAdminI18n(lng = ADMIN_DEFAULT_LOCALE) {
  const instance = i18next.createInstance()
  instance.use(initReactI18next).init({
    resources: { fr: { admin: fr }, ht: { admin: ht } },
    lng,
    supportedLngs: ADMIN_LOCALES,
    fallbackLng: ADMIN_DEFAULT_LOCALE,
    defaultNS: 'admin',
    ns: ['admin'],
    initAsync: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  })
  return instance
}
