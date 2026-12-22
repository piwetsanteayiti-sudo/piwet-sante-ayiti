import type { EditorialTableConfig } from '../../common/editorial-store.js';

/** Taille de page de la liste publique (grille de 3 × 3 cartes). */
export const DEFAULT_NEWS_PAGE_SIZE = 9;

/**
 * Bornes de la date de parution saisie à la publication : pas avant 2000
 * (actualités anciennes reprises avec leur date d'origine), pas plus d'un an
 * à l'avance (programmation).
 */
export const PUBLISHED_AT_MIN = '2000-01-01T00:00:00.000Z';
export const PUBLISHED_AT_MAX_DAYS_AHEAD = 366;

/** Limite de débit de la liste publique, comme le catalogue des publications. */
export const NEWS_LIST_THROTTLE = { limit: 30, ttl: 60_000 } as const;

/** Colonnes d'administration (liste explicite, CLAUDE.md règle 2). */
export const NEWS_STORE: EditorialTableConfig = {
  table: 'news',
  translationTable: 'news_translations',
  foreignKey: 'news_id',
  columns: 'id, slug, cover_id, status, published_at, created_at, updated_at',
  translationColumns: 'locale, title, summary, body, seo_title, seo_description, updated_at',
  resource: 'news',
  orderBy: { column: 'created_at', ascending: false },
  sortable: ['updated_at', 'created_at', 'published_at', 'slug'],
};
