/**
 * Configuration publique du site. Aucune donnée sensible : tout ce fichier
 * part dans le navigateur.
 */

/** Langues (décision B1 : préfixe /ht, /fr, /es, /en). HT par défaut, à confirmer (§ 22). */
export const LOCALES = ['ht', 'fr', 'es', 'en']
export const DEFAULT_LOCALE = 'ht'

export function isLocale(value) {
  return LOCALES.includes(value)
}

/**
 * Pages publiques du § 13.4. `path` est le chemin sans préfixe de langue,
 * identique dans les quatre langues (décision B1). `key` sert aux libellés
 * i18n (`nav.<key>`) et aux titres de page.
 */
export const PAGES = [
  { key: 'home', path: '' },
  { key: 'about', path: 'a-propos' },
  { key: 'expertise', path: 'expertise' },
  { key: 'services', path: 'services' },
  { key: 'publications', path: 'publications' },
  { key: 'partnerships', path: 'partenariats' },
  { key: 'news', path: 'actualites' },
  { key: 'contact', path: 'contact' },
  { key: 'founder', path: 'fondateur' },
]

/**
 * Page de résultats de la recherche globale (M6), hors menu. /recherche était
 * la page « Recherche » du § 13.4, fusionnée dans /publications (voir
 * PAGE_REDIRECTS).
 */
export const SEARCH_PAGE_PATH = 'rechercher'

/**
 * Anciennes pages redirigées (redirection permanente, pré-rendue) : la page
 * « Recherche » ne présentait que les publications récentes et un lien vers
 * le catalogue ; elle est fusionnée dans « Recherche et publications »
 * (/publications, décision du 23/12/2026). Les liens existants restent valides.
 */
export const PAGE_REDIRECTS = { recherche: 'publications' }

/** Plan du site (lien de la barre basse du pied de page), hors menu. */
export const SITEMAP_PAGE_PATH = 'plan-du-site'

/** Pages des liens de l'e-mail de l'infolettre (M8), hors menu et hors sitemap. */
export const NEWSLETTER_PAGE_PATHS = ['infolettre/confirmation', 'infolettre/desabonnement']

/** Chemin localisé : localizedPath('fr', 'a-propos') → '/fr/a-propos'. */
export function localizedPath(locale, path = '') {
  return path ? `/${locale}/${path}` : `/${locale}`
}

/**
 * Origine publique du site, pour les URL absolues (canonical, hreflang).
 * Variable non sensible ; à définir par environnement.
 */
// import.meta.env n'existe pas quand react-router.config.js charge ce fichier sous Node.
export const SITE_URL = (import.meta.env?.VITE_SITE_URL || 'http://localhost:5173').replace(/\/$/, '')

/** Clé de stockage du choix de langue (persistance navigateur, § 13.1). */
export const LOCALE_STORAGE_KEY = 'piwet.locale'

/**
 * Coordonnées publiques par défaut (cahier § 9.4 ; téléphones confirmés le
 * 21/12/2026), utilisées dans le HTML pré-rendu et si l'API ne répond pas.
 * La source de vérité reste GET /site-settings (table site_settings).
 */
export const DEFAULT_CONTACT = {
  email: 'piwetsanteayiti@gmail.com',
  phones: ['+(509) 33 84 6346', '+1 (912) 915 1830'],
}

/** Lien tel: à partir d'un numéro affiché : garde « + » et les chiffres. */
export function telHref(phone) {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}
