import type { CatalogConfig } from '../../common/catalog.js';

/** Icônes des types de partenaires (CHECK de 0007, dessinées dans le frontend). */
export const PARTNERSHIP_TYPE_ICONS = [
  'public-institutions',
  'international-organizations',
  'universities',
  'hospitals',
  'community-organizations',
  'private-sector',
] as const;
export type PartnershipTypeIcon = (typeof PARTNERSHIP_TYPE_ICONS)[number];

/** Icônes des axes de collaboration (CHECK de 0007). */
export const PARTNERSHIP_AXIS_ICONS = [
  'research',
  'technical-assistance',
  'capacity-building',
  'program-implementation',
] as const;
export type PartnershipAxisIcon = (typeof PARTNERSHIP_AXIS_ICONS)[number];

/** Types de partenaires (§ 9.1) : libellé `name`, description courte en texte brut. */
export const PARTNERSHIP_TYPE_CATALOG: CatalogConfig = {
  table: 'partnership_types',
  translationTable: 'partnership_translations',
  foreignKey: 'type_id',
  labelColumn: 'name',
  resource: 'partnership_type',
  variant: 'simple',
};

/** Axes de collaboration (§ 9.2) : libellé `title`, description courte en texte brut. */
export const PARTNERSHIP_AXIS_CATALOG: CatalogConfig = {
  table: 'partnership_axes',
  translationTable: 'partnership_axis_translations',
  foreignKey: 'axis_id',
  labelColumn: 'title',
  resource: 'partnership_axis',
  variant: 'simple',
};
