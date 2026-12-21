import { useTranslation } from 'react-i18next'
import { translateWithDetails } from './details.js'

/**
 * Traduit une clé et signale un repli : si le texte vient d'une autre langue
 * que la langue de la page (traduction manquante → français), il est entouré
 * d'un <span lang="…">, pour les lecteurs d'écran (WCAG 3.1.2) et pour que le
 * repli reste visible dans le HTML. Les traductions ne sont jamais inventées.
 */
export function T({ k, values }) {
  const { t, i18n } = useTranslation()
  const { res, usedLng } = translateWithDetails(t, k, values)
  return usedLng && usedLng !== i18n.language ? <span lang={usedLng}>{res}</span> : res
}
