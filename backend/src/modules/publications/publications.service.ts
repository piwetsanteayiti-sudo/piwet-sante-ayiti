import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { PageMeta } from '../../common/editorial-store.js';
import { NOT_FOUND_MESSAGE, nowIso, pickTranslation, toHttpError, type Localized } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { MediaService, type MediaRow } from '../media/media.service.js';
import { DEFAULT_PAGE_SIZE, PUBLICATION_TYPES, type PublicationType } from './publications.config.js';

/** Carte du catalogue (maquette « Publications »). */
export interface PublicationSummary extends Localized {
  slug: string;
  type: PublicationType;
  publicationDate: string;
  authors: string;
  title: string;
  summary: string | null;
  cover: { url: string; alt: string | null } | null;
  pdf: { url: string; sizeBytes: number } | null;
}

/** Fiche détaillée d'une publication. */
export interface PublicationDetail extends PublicationSummary {
  description: string | null;
  keywords: string[];
  doi: string | null;
  license: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface PublicationFacets {
  /** Nombre de publications publiées par catégorie (toutes catégories listées). */
  categories: { value: PublicationType; total: number }[];
  /** Années de parution présentes, de la plus récente à la plus ancienne. */
  years: { value: number; total: number }[];
  total: number;
}

export interface PublicationsPage {
  data: PublicationSummary[];
  meta: PageMeta;
  facets: PublicationFacets;
}

export interface PublicationFilters {
  category?: PublicationType;
  year?: number;
  q?: string;
  page: number;
  limit: number;
}

interface PublicTranslationRow {
  locale: Locale;
  title: string;
  summary: string | null;
  description?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
}

interface PublicRow {
  id: string;
  slug: string;
  type: PublicationType;
  publication_date: string;
  authors: string;
  keywords?: string[];
  doi?: string | null;
  license?: string | null;
  cover_id: string | null;
  pdf_id: string | null;
  translations: PublicTranslationRow[];
}

const SUMMARY_COLUMNS =
  'id, slug, type, publication_date, authors, cover_id, pdf_id, translations:publication_translations(locale, title, summary)';
const DETAIL_COLUMNS =
  'id, slug, type, publication_date, authors, keywords, doi, license, cover_id, pdf_id, ' +
  'translations:publication_translations(locale, title, summary, description, seo_title, seo_description)';

/**
 * Publications publiées (GET /publications, /publications/:slug). Chaque
 * requête filtre status = 'published' et published_at <= now() dans ce
 * service (la clé service_role ignore la RLS, CLAUDE.md règle 2) ; la
 * recherche passe par search_publications (0006), qui applique les mêmes
 * filtres. Les fichiers ne sont liés que s'ils sont dans un bucket public.
 */
@Injectable()
export class PublicationsService {
  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly media: MediaService,
  ) {}

  async list(filters: PublicationFilters, locale: Locale): Promise<PublicationsPage> {
    const { page, limit } = filters;
    const [found, facets] = await Promise.all([this.search(filters, (page - 1) * limit), this.facets()]);
    let total = found[0]?.total_count ?? 0;
    // Page au-delà de la dernière : le total vient d'une recherche sur la première.
    if (found.length === 0 && page > 1) total = (await this.search({ ...filters, limit: 1 }, 0))[0]?.total_count ?? 0;

    const ids = found.map((row) => row.id);
    const rows = await this.findPublished(ids);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const media = await this.media.findByIds(rows.flatMap((row) => [row.cover_id, row.pdf_id]));
    const data = ids.flatMap((id) => {
      const row = byId.get(id);
      return (row && this.toSummary(row, locale, media)) ?? [];
    });
    return { data, meta: { page, limit, total: Number(total), totalPages: Math.ceil(Number(total) / limit) }, facets };
  }

  /** Fiche publiée par son slug ; 404 si absente, non publiée ou sans texte. */
  async getBySlug(slug: string, locale: Locale): Promise<PublicationDetail> {
    const { data, error } = await this.supabase
      .from('publications')
      .select(DETAIL_COLUMNS)
      .eq('slug', slug)
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .maybeSingle<PublicRow>();
    if (error) throw toHttpError(error);
    const media = await this.media.findByIds([data?.cover_id, data?.pdf_id]);
    const summary = data ? this.toSummary(data, locale, media) : null;
    if (!data || !summary) throw new NotFoundException(NOT_FOUND_MESSAGE);
    const t = pickTranslation(data.translations, locale)!;
    return {
      ...summary,
      description: t.description ?? null,
      keywords: data.keywords ?? [],
      doi: data.doi ?? null,
      license: data.license ?? null,
      seoTitle: t.seo_title ?? null,
      seoDescription: t.seo_description ?? null,
    };
  }

  private async search(filters: PublicationFilters, offset: number): Promise<{ id: string; total_count: number }[]> {
    const { data, error } = await this.supabase
      .rpc('search_publications', {
        p_q: filters.q || null,
        p_type: filters.category ?? null,
        p_year: filters.year ?? null,
        p_limit: filters.limit ?? DEFAULT_PAGE_SIZE,
        p_offset: offset,
      });
    if (error) throw toHttpError(error);
    return (data ?? []) as { id: string; total_count: number }[];
  }

  private async facets(): Promise<PublicationFacets> {
    const { data, error } = await this.supabase.rpc('publication_facets');
    if (error) throw toHttpError(error);
    const rows = (data ?? []) as { facet: 'type' | 'year'; value: string; total: number }[];
    const count = (facet: string, value: string) =>
      Number(rows.find((r) => r.facet === facet && r.value === value)?.total ?? 0);
    const categories = PUBLICATION_TYPES.map((value) => ({ value, total: count('type', value) }));
    const years = rows
      .filter((r) => r.facet === 'year')
      .map((r) => ({ value: Number(r.value), total: Number(r.total) }))
      .sort((a, b) => b.value - a.value);
    return { categories, years, total: categories.reduce((sum, c) => sum + c.total, 0) };
  }

  /** Relit les publications trouvées avec les filtres publics (défense en profondeur). */
  private async findPublished(ids: string[]): Promise<PublicRow[]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.supabase
      .from('publications')
      .select(SUMMARY_COLUMNS)
      .in('id', ids)
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .returns<PublicRow[]>();
    if (error) throw toHttpError(error);
    return data ?? [];
  }

  private toSummary(row: PublicRow, locale: Locale, media: Map<string, MediaRow>): PublicationSummary | null {
    const t = pickTranslation(row.translations, locale);
    if (!t) return null;
    const cover = row.cover_id ? media.get(row.cover_id) : undefined;
    const pdf = row.pdf_id ? media.get(row.pdf_id) : undefined;
    const coverUrl = this.media.publicUrl(cover);
    const pdfUrl = this.media.publicUrl(pdf);
    return {
      slug: row.slug,
      type: row.type,
      publicationDate: row.publication_date,
      authors: row.authors,
      title: t.title,
      summary: t.summary ?? null,
      cover: cover && coverUrl ? { url: coverUrl, alt: cover.alt_text } : null,
      pdf: pdf && pdfUrl ? { url: pdfUrl, sizeBytes: pdf.size_bytes } : null,
      locale: t.locale,
      fallback: t.fallback,
    };
  }
}
