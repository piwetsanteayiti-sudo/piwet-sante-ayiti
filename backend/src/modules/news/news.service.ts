import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { PageMeta } from '../../common/editorial-store.js';
import { NOT_FOUND_MESSAGE, nowIso, pickTranslation, toHttpError, type Localized } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { MediaService, type MediaRow } from '../media/media.service.js';

/** Carte de la liste et de l'accueil. */
export interface NewsSummary extends Localized {
  slug: string;
  /** Date affichée et de tri (published_at). */
  publishedAt: string;
  title: string;
  summary: string | null;
  cover: { url: string; alt: string | null } | null;
}

/** Fiche détaillée (corps déjà assaini à l'enregistrement). */
export interface NewsDetail extends NewsSummary {
  body: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface NewsPage {
  data: NewsSummary[];
  meta: PageMeta;
}

interface PublicTranslationRow {
  locale: Locale;
  title: string;
  summary: string | null;
  body?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
}

interface PublicRow {
  id: string;
  slug: string;
  cover_id: string | null;
  published_at: string;
  translations: PublicTranslationRow[];
}

const SUMMARY_COLUMNS = 'id, slug, cover_id, published_at, translations:news_translations(locale, title, summary)';
const DETAIL_COLUMNS =
  'id, slug, cover_id, published_at, translations:news_translations(locale, title, summary, body, seo_title, seo_description)';

/**
 * Actualités publiées (GET /news, /news/:slug). Chaque requête filtre
 * status = 'published' et published_at <= now() dans ce service (la clé
 * service_role ignore la RLS, CLAUDE.md règle 2) : une actualité programmée
 * reste invisible jusqu'à sa date. La couverture n'est liée que si elle est
 * dans un bucket public.
 */
@Injectable()
export class NewsService {
  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly media: MediaService,
  ) {}

  /** Liste paginée, de la plus récente à la plus ancienne. */
  async list(page: number, limit: number, locale: Locale): Promise<NewsPage> {
    const from = (page - 1) * limit;
    const { data, error, count } = await this.supabase
      .from('news')
      .select(SUMMARY_COLUMNS, { count: 'exact' })
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .order('published_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + limit - 1)
      .returns<PublicRow[]>();
    if (error) throw toHttpError(error);
    const rows = data ?? [];
    const media = await this.media.findByIds(rows.map((row) => row.cover_id));
    const total = count ?? 0;
    return {
      data: rows.flatMap((row) => this.toSummary(row, locale, media) ?? []),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /** Fiche publiée par son slug ; 404 si absente, non publiée, programmée ou sans texte. */
  async getBySlug(slug: string, locale: Locale): Promise<NewsDetail> {
    const { data, error } = await this.supabase
      .from('news')
      .select(DETAIL_COLUMNS)
      .eq('slug', slug)
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .maybeSingle<PublicRow>();
    if (error) throw toHttpError(error);
    const media = await this.media.findByIds([data?.cover_id]);
    const summary = data ? this.toSummary(data, locale, media) : null;
    if (!data || !summary) throw new NotFoundException(NOT_FOUND_MESSAGE);
    const t = pickTranslation(data.translations, locale)!;
    return {
      ...summary,
      body: t.body ?? null,
      seoTitle: t.seo_title ?? null,
      seoDescription: t.seo_description ?? null,
    };
  }

  private toSummary(row: PublicRow, locale: Locale, media: Map<string, MediaRow>): NewsSummary | null {
    const t = pickTranslation(row.translations, locale);
    if (!t) return null;
    const cover = row.cover_id ? media.get(row.cover_id) : undefined;
    const coverUrl = this.media.publicUrl(cover);
    return {
      slug: row.slug,
      publishedAt: row.published_at,
      title: t.title,
      summary: t.summary ?? null,
      cover: cover && coverUrl ? { url: coverUrl, alt: cover.alt_text } : null,
      locale: t.locale,
      fallback: t.fallback,
    };
  }
}
