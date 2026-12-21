import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { CatalogReader, type CatalogDetail, type CatalogEntry } from '../../common/catalog.js';
import type { Localized } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { SERVICES_CATALOG } from './services.config.js';

/** Carte d'un service (cahier § 7.3). */
export interface ServiceSummary extends Localized {
  slug: string;
  icon: string;
  title: string;
  shortDescription: string | null;
}

/** Fiche détaillée d'un service. */
export interface ServiceDetail extends ServiceSummary {
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

/** Services publiés (GET /services, /services/:slug). */
@Injectable()
export class ServicesService {
  private readonly reader: CatalogReader;

  constructor(@Inject(SUPABASE_CLIENT) supabase: SupabaseClient) {
    this.reader = new CatalogReader(supabase, SERVICES_CATALOG);
  }

  async list(locale: Locale): Promise<ServiceSummary[]> {
    return (await this.reader.list(locale)).map(toSummary);
  }

  async get(slug: string, locale: Locale): Promise<ServiceDetail> {
    const detail: CatalogDetail = await this.reader.getBySlug(slug, locale);
    return {
      ...toSummary(detail),
      description: detail.description,
      seoTitle: detail.seoTitle,
      seoDescription: detail.seoDescription,
    };
  }
}

function toSummary({ slug, icon, label, shortDescription, locale, fallback }: CatalogEntry): ServiceSummary {
  return { slug, icon, title: label, shortDescription, locale, fallback };
}
