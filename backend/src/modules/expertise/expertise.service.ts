import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { CatalogReader, type CatalogDetail, type CatalogEntry } from '../../common/catalog.js';
import type { Localized } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { EXPERTISE_CATALOG } from './expertise.config.js';

/** Carte d'un domaine (cahier § 7.3). */
export interface ExpertiseSummary extends Localized {
  slug: string;
  icon: string;
  name: string;
  shortDescription: string | null;
}

/** Fiche détaillée d'un domaine. */
export interface ExpertiseDetail extends ExpertiseSummary {
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

/** Domaines d'expertise publiés (GET /expertise, /expertise/:slug). */
@Injectable()
export class ExpertiseService {
  private readonly reader: CatalogReader;

  constructor(@Inject(SUPABASE_CLIENT) supabase: SupabaseClient) {
    this.reader = new CatalogReader(supabase, EXPERTISE_CATALOG);
  }

  async list(locale: Locale): Promise<ExpertiseSummary[]> {
    return (await this.reader.list(locale)).map(toSummary);
  }

  async get(slug: string, locale: Locale): Promise<ExpertiseDetail> {
    const detail: CatalogDetail = await this.reader.getBySlug(slug, locale);
    return {
      ...toSummary(detail),
      description: detail.description,
      seoTitle: detail.seoTitle,
      seoDescription: detail.seoDescription,
    };
  }
}

function toSummary({ slug, icon, label, shortDescription, locale, fallback }: CatalogEntry): ExpertiseSummary {
  return { slug, icon, name: label, shortDescription, locale, fallback };
}
