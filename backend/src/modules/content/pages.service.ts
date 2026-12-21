import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  NOT_FOUND_MESSAGE,
  nowIso,
  pickTranslation,
  toHttpError,
  type Localized,
} from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';

export const PAGE_TYPES = ['home', 'about', 'about_section', 'standard'] as const;
export type PageType = (typeof PAGE_TYPES)[number];

/** Page publique localisée. */
export interface PageContent extends Localized {
  slug: string;
  type: PageType;
  title: string;
  summary: string | null;
  body: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

interface PageTranslationRow {
  locale: Locale;
  title: string;
  summary: string | null;
  body: string | null;
  seo_title: string | null;
  seo_description: string | null;
}

interface PublicPageRow {
  slug: string;
  page_type: PageType;
  page_translations: PageTranslationRow[];
}

/** Colonnes publiques : aucun identifiant interne ni date de modification. */
const PUBLIC_COLUMNS =
  'slug, page_type, page_translations(locale, title, summary, body, seo_title, seo_description)';

/**
 * Pages institutionnelles publiques. service_role ignore la RLS : le statut
 * publié et la date de publication sont filtrés ici (CLAUDE.md règle 2).
 */
@Injectable()
export class PagesService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  /** Page publiée par son slug ; 404 si absente, non publiée ou sans texte. */
  async getBySlug(slug: string, locale: Locale): Promise<PageContent> {
    const { data, error } = await this.supabase
      .from('pages')
      .select(PUBLIC_COLUMNS)
      .eq('slug', slug)
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .maybeSingle<PublicPageRow>();
    if (error) throw toHttpError(error);
    const page = data ? toPageContent(data, locale) : null;
    if (!page) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return page;
  }

  /** Pages publiées d'un type, dans l'ordre éditorial (sans texte : ignorées). */
  async listByType(type: PageType, locale: Locale): Promise<PageContent[]> {
    const { data, error } = await this.supabase
      .from('pages')
      .select(PUBLIC_COLUMNS)
      .eq('page_type', type)
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .order('sort_order', { ascending: true })
      .returns<PublicPageRow[]>();
    if (error) throw toHttpError(error);
    return (data ?? []).flatMap((row) => toPageContent(row, locale) ?? []);
  }
}

function toPageContent(row: PublicPageRow, locale: Locale): PageContent | null {
  const t = pickTranslation(row.page_translations, locale);
  if (!t) return null;
  return {
    slug: row.slug,
    type: row.page_type,
    title: t.title,
    summary: t.summary,
    body: t.body,
    seoTitle: t.seo_title,
    seoDescription: t.seo_description,
    locale: t.locale,
    fallback: t.fallback,
  };
}
