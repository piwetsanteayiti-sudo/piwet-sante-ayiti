import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { CatalogReader, type CatalogEntry } from '../../common/catalog.js';
import type { Localized } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { PARTNERSHIP_AXIS_CATALOG, PARTNERSHIP_TYPE_CATALOG } from './partnerships.config.js';

/** Type de partenaire publié (§ 9.1). */
export interface PartnershipType extends Localized {
  slug: string;
  icon: string;
  name: string;
  description: string | null;
}

/** Axe de collaboration publié (§ 9.2). */
export interface PartnershipAxis extends Localized {
  slug: string;
  icon: string;
  title: string;
  description: string | null;
}

export interface PartnershipsContent {
  types: PartnershipType[];
  axes: PartnershipAxis[];
}

/** Partenariats publiés (GET /partnerships) : types et axes, dans l'ordre administrable. */
@Injectable()
export class PartnershipsService {
  private readonly types: CatalogReader;
  private readonly axes: CatalogReader;

  constructor(@Inject(SUPABASE_CLIENT) supabase: SupabaseClient) {
    this.types = new CatalogReader(supabase, PARTNERSHIP_TYPE_CATALOG);
    this.axes = new CatalogReader(supabase, PARTNERSHIP_AXIS_CATALOG);
  }

  async get(locale: Locale): Promise<PartnershipsContent> {
    const [types, axes] = await Promise.all([this.types.list(locale), this.axes.list(locale)]);
    return {
      types: types.map((e) => ({ ...common(e), name: e.label })),
      axes: axes.map((e) => ({ ...common(e), title: e.label })),
    };
  }
}

function common({ slug, icon, shortDescription, locale, fallback }: CatalogEntry) {
  return { slug, icon, description: shortDescription, locale, fallback };
}
