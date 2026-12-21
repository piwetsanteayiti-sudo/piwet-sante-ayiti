import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { DEFAULT_LOCALE, LOCALES } from '../config/site.js'
import en from './locales/en/common.json'
import es from './locales/es/common.json'
import fr from './locales/fr/common.json'
import ht from './locales/ht/common.json'

/**
 * i18n de l'interface commune. Ressources incluses dans le bundle et
 * initialisation synchrone : le pré-rendu produit directement le texte de
 * chaque langue. La langue active vient de l'URL (/:lang), fixée par
 * PublicLayout. Une clé absente se replie sur le français (langue source) ;
 * le composant <T> marque alors le texte lang="fr".
 */
i18n.use(initReactI18next).init({
  resources: {
    ht: { common: ht },
    fr: { common: fr },
    es: { common: es },
    en: { common: en },
  },
  lng: DEFAULT_LOCALE,
  supportedLngs: LOCALES,
  fallbackLng: 'fr',
  defaultNS: 'common',
  ns: ['common'],
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
