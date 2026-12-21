/**
 * Mise en forme des métadonnées. Les noms de mois viennent des traductions
 * de l'interface (date.months) et non d'Intl : le créole haïtien n'est pas
 * pris en charge par tous les navigateurs, et le HTML pré-rendu doit être
 * identique au rendu du navigateur.
 */

/** « Mars 2025 » à partir de « 2025-03-15 » (sans conversion de fuseau). */
export function formatPublicationDate(date, t) {
  if (!date) return null
  const [year, month] = date.split('-').map(Number)
  const months = t('date.months', { returnObjects: true })
  const name = Array.isArray(months) ? months[month - 1] : null
  return name ? `${name} ${year}` : String(year)
}

/** Taille lisible : « 240 Ko », « 1,2 Mo » (séparateur décimal de la langue). */
export function formatFileSize(bytes, t, locale) {
  if (!Number.isInteger(bytes) || bytes <= 0) return null
  const tag = locale === 'ht' ? 'fr' : locale
  if (bytes < 1024 * 1024) {
    return t('units.kb', { value: Math.max(1, Math.round(bytes / 1024)) })
  }
  const value = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024))
  return t('units.mb', { value })
}

/** Lien DOI (https://doi.org/…), chaque segment encodé. */
export function doiHref(doi) {
  return `https://doi.org/${doi.split('/').map(encodeURIComponent).join('/')}`
}
