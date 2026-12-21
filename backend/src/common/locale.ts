/** Langues de la plateforme (cahier § 10, contrainte CHECK des migrations). */
export const LOCALES = ['ht', 'fr', 'es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** Langue par défaut (HT, à confirmer : cahier § 22). */
export const DEFAULT_LOCALE: Locale = 'ht';

/**
 * Dernier repli pour un libellé d'interface : le français, seule langue dont
 * les textes sont aujourd'hui complets (cahier). À revoir quand les
 * traductions HT seront fournies.
 */
export const LAST_RESORT_LOCALE: Locale = 'fr';

/** Ordre de recherche d'une traduction : demandée, par défaut, puis repli. */
export function localeFallbackChain(requested: Locale): Locale[] {
  return [...new Set<Locale>([requested, DEFAULT_LOCALE, LAST_RESORT_LOCALE])];
}
