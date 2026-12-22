import { LOCALES, SITE_URL } from '../../config/site.js'

/**
 * Métadonnées des pages publiques (cahier § 18.4) : titre, description,
 * adresse canonique et Open Graph, par page et par langue. Fonctions pures,
 * testées à part ; le rendu est dans PageMeta.jsx.
 */

export const SITE_NAME = 'PIWÈT SANTE AYITI'
/** Longueur conseillée d'une description pour les moteurs (§ 15 : seo_description ≤ 160). */
export const DESCRIPTION_MAX = 160

/** Locale Open Graph (langue_PAYS) de chaque langue du site. */
export const OG_LOCALES = { ht: 'ht_HT', fr: 'fr_FR', es: 'es_ES', en: 'en_US' }

/** Titre du document : « Page | PIWÈT SANTE AYITI », ou le nom du site seul. */
export function documentTitle(title) {
  const clean = String(title ?? '').replace(/\s+/g, ' ').trim()
  return clean && clean !== SITE_NAME ? `${clean} | ${SITE_NAME}` : SITE_NAME
}

/** Description en texte brut sur une ligne, coupée à 160 caractères sur une fin de mot. */
export function metaDescription(text) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length <= DESCRIPTION_MAX) return clean
  const cut = clean.slice(0, DESCRIPTION_MAX - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > DESCRIPTION_MAX * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`
}

/**
 * Adresse absolue d'une image de partage. Acceptée : une URL https (couverture
 * servie par le stockage public, déjà vérifiée par la couche API) ou un chemin
 * du site commençant par « / » (image du build). Tout le reste est refusé.
 */
export function absoluteImageUrl(src) {
  if (typeof src !== 'string' || !src) return null
  if (/^https:\/\/[^\s"'<>]+$/i.test(src)) return src
  if (/^\/(?!\/)[^\s"'<>]*$/.test(src)) return `${SITE_URL}${src}`
  return null
}

/** Adresse absolue d'un chemin du site, sans barre finale. */
export function absoluteUrl(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return `${SITE_URL}${path}`
}

/** Locales Open Graph des autres langues (og:locale:alternate). */
export function alternateOgLocales(locale) {
  return LOCALES.filter((code) => code !== locale).map((code) => OG_LOCALES[code])
}

/** Date ISO (AAAA-MM-JJ, avec heure facultative) : seule forme acceptée pour article:published_time. */
export function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2}))?$/.test(value)
}
