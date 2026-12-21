import type { CatalogConfig } from '../../common/catalog.js';

/** Icônes des domaines (CHECK de 0003_expertise_services.sql, dessinées dans le frontend). */
export const EXPERTISE_ICONS = [
  'public-health',
  'health-policy',
  'health-economics',
  'quality-management',
  'medical-audit',
  'health-services',
  'health-communication',
  'digital-health',
  'scientific-research',
] as const;
export type ExpertiseIcon = (typeof EXPERTISE_ICONS)[number];

export const EXPERTISE_CATALOG: CatalogConfig = {
  table: 'expertise_domains',
  translationTable: 'expertise_translations',
  foreignKey: 'domain_id',
  labelColumn: 'name',
  extraColumns: ['image_id'],
  resource: 'expertise',
};
