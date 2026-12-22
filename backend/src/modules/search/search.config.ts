/**
 * Recherche globale (M6, cahier § 10.2) : types de contenus cherchés, dans
 * l'ordre d'affichage des compteurs, et tables relues pour confirmer qu'un
 * résultat est bien publié (défense en profondeur, CLAUDE.md règle 2).
 */
export const SEARCH_TYPES = ['page', 'expertise', 'service', 'publication', 'news'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export const SEARCH_TABLES: Record<SearchType, string> = {
  page: 'pages',
  expertise: 'expertise_domains',
  service: 'services',
  publication: 'publications',
  news: 'news',
};

/** Pages institutionnelles cherchées : celles qui ont une route publique (0010). */
export const SEARCHABLE_PAGE_TYPES = ['home', 'about', 'about_section'] as const;

/** Saisie : 2 à 100 caractères (threat-model M10, M23). */
export const SEARCH_Q_MIN = 2;
export const SEARCH_Q_MAX = 100;

/** Pagination : 10 résultats par défaut, 20 au plus (plafond aussi dans search_site). */
export const DEFAULT_SEARCH_PAGE_SIZE = 10;
export const MAX_SEARCH_PAGE_SIZE = 20;

/** Longueur maximale de l'extrait renvoyé, en caractères. */
export const SEARCH_EXCERPT_MAX = 200;

/** Limite de débit renforcée : 30 recherches par minute et par adresse IP (M10). */
export const SEARCH_THROTTLE = { limit: 30, ttl: 60_000 } as const;
