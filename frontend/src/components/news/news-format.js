/**
 * Mise en forme des actualités : date de parution et liens de partage.
 *
 * La date (published_at, en UTC) est affichée dans le fuseau d'Haïti, quel
 * que soit le fuseau du visiteur ou du serveur de pré-rendu : le HTML
 * pré-rendu et le rendu du navigateur sont donc identiques. Les noms de mois
 * viennent des traductions (date.monthsInDate), pas d'Intl, qui ne prend pas
 * en charge le créole haïtien partout.
 */

export const SITE_TIME_ZONE = 'America/Port-au-Prince'

/** Cartes par page de la liste (grille de 3 × 3), comme la taille par défaut de l'API. */
export const NEWS_PAGE_SIZE = 9
const MAX_PAGE = 1000

/** Page demandée (?page=) ; une valeur invalide revient à la première page. */
export function readNewsPage(searchParams) {
  const page = Number(searchParams.get('page'))
  return Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1
}

/** Jour, mois (1–12) et année d'un instant ISO, dans le fuseau d'Haïti. */
export function dateParts(iso) {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return null
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SITE_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(time))
  const get = (type) => Number(parts.find((p) => p.type === type)?.value)
  return { day: get('day'), month: get('month'), year: get('year') }
}

/** « 2 mars 2026 », « 2 de marzo de 2026 », « March 2, 2026 » selon la langue. */
export function formatNewsDate(iso, t) {
  const parts = dateParts(iso)
  if (!parts) return null
  const months = t('date.monthsInDate', { returnObjects: true })
  const month = Array.isArray(months) ? months[parts.month - 1] : null
  if (!month) return String(parts.year)
  const day = parts.day === 1 ? t('date.firstDay') : String(parts.day)
  return t('date.full', { day, month, year: parts.year })
}

/** Valeur de l'attribut datetime : la date du jour en Haïti (AAAA-MM-JJ). */
export function newsDateTime(iso) {
  const parts = dateParts(iso)
  if (!parts) return undefined
  const pad = (n) => String(n).padStart(2, '0')
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
}

/**
 * Liens de partage (cahier § 10.1) : simples liens https vers les pages de
 * partage des réseaux, construits à partir de l'URL de la page et du titre,
 * encodés. Aucun script ni pixel tiers n'est chargé.
 */
export function shareLinks(pageUrl, title) {
  const url = encodeURIComponent(pageUrl)
  const text = encodeURIComponent(title)
  return [
    { network: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${url}` },
    { network: 'linkedin', label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${url}` },
    { network: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${text}%20${url}` },
    { network: 'x', label: 'X', href: `https://x.com/intent/post?url=${url}&text=${text}` },
  ]
}
