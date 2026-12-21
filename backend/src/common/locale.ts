/** Langues de la plateforme (cahier § 10, contrainte CHECK des migrations). */
export const LOCALES = ['ht', 'fr', 'es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** Langue par défaut (HT, à confirmer : cahier § 22). */
export const DEFAULT_LOCALE: Locale = 'ht';

/**
 * Langue de repli d'un libellé : le français, seule langue dont les textes
 * sont aujourd'hui complets (cahier). Même règle que le frontend (décision du
 * 21/12/2026) : un visiteur ES ou EN ne voit jamais de créole mélangé au
 * français.
 */
export const FALLBACK_LOCALE: Locale = 'fr';

/** Ordre de recherche d'une traduction : langue demandée, puis français. */
export function localeFallbackChain(requested: Locale): Locale[] {
  return [...new Set<Locale>([requested, FALLBACK_LOCALE])];
}
