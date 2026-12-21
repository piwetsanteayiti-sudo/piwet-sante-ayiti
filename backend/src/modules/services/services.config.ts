import type { CatalogConfig } from '../../common/catalog.js';

/** Icônes des services (CHECK de 0003_expertise_services.sql, dessinées dans le frontend). */
export const SERVICE_ICONS = [
  'consulting',
  'research-studies',
  'training',
  'technical-assistance',
  'program-evaluation',
  'strategic-planning',
  'quality-audit',
  'health-innovation',
] as const;
export type ServiceIcon = (typeof SERVICE_ICONS)[number];

export const SERVICES_CATALOG: CatalogConfig = {
  table: 'services',
  translationTable: 'service_translations',
  foreignKey: 'service_id',
  labelColumn: 'title',
  resource: 'services',
};
