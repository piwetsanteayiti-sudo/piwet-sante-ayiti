import type { EditorialTableConfig } from '../../common/editorial-store.js';

/**
 * Catégories de publication (cahier § 7.4, maquette « Publications », CHECK
 * de publications.type dans 0006). Le libellé de chaque catégorie est
 * traduit par le frontend.
 */
export const PUBLICATION_TYPES = [
  'scientific-article',
  'technical-report',
  'study',
  'policy-brief',
  'guide-tool',
] as const;
export type PublicationType = (typeof PUBLICATION_TYPES)[number];

/** Taille de page du catalogue public (maquette : 6 cartes). */
export const DEFAULT_PAGE_SIZE = 6;

/** Colonnes d'administration (liste explicite, CLAUDE.md règle 2). */
export const PUBLICATION_STORE: EditorialTableConfig = {
  table: 'publications',
  translationTable: 'publication_translations',
  foreignKey: 'publication_id',
  columns:
    'id, slug, type, publication_date, authors, keywords, doi, license, cover_id, pdf_id, status, published_at, created_at, updated_at',
  translationColumns: 'locale, title, summary, description, seo_title, seo_description, updated_at',
  resource: 'publications',
  orderBy: { column: 'publication_date', ascending: false },
  sortable: ['updated_at', 'created_at', 'published_at', 'publication_date', 'slug'],
};
