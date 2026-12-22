import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { SLUG_PATTERN } from '../../common/dto/params.dto.js';
import type { PageMeta } from '../../common/editorial-store.js';
import { nowIso, toHttpError, type Localized } from '../../common/editorial.js';
import { LOCALES, type Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import {
  SEARCHABLE_PAGE_TYPES,
  SEARCH_EXCERPT_MAX,
  SEARCH_TABLES,
  SEARCH_TYPES,
  type SearchType,
} from './search.config.js';

export interface SearchParams {
  q: string;
  locale: Locale;
  type: SearchType | null;
  page: number;
  limit: number;
}

/** Un résultat : type, destination (slug), titre et extrait en texte brut. */
export interface SearchResult extends Localized {
  type: SearchType;
  slug: string;
  /** Pour une page institutionnelle : home, about ou about_section. */
  pageType?: string;
  title: string;
  excerpt: string;
}

export interface SearchPage {
  data: SearchResult[];
  meta: PageMeta;
  /** Résultats par type, sans tenir compte du filtre de type. */
  counts: Record<SearchType, number>;
}

/** Réponse de public.search_site (0010). */
interface SearchSiteResponse {
  total?: unknown;
  counts?: unknown;
  results?: unknown;
}

interface SearchSiteRow {
  type?: unknown;
  slug?: unknown;
  pageType?: unknown;
  locale?: unknown;
  title?: unknown;
  excerpt?: unknown;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/**
 * Extrait affichable : entités HTML décodées (le corps est stocké assaini,
 * donc encodé), blancs normalisés, coupé à SEARCH_EXCERPT_MAX caractères sur
 * une fin de mot. Toujours du texte brut : le frontend l'affiche échappé.
 */
export function toExcerpt(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value
    .replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]+);/gi, (entity, code: string) => {
      const lower = code.toLowerCase();
      if (lower.startsWith('#')) {
        const point = lower.startsWith('#x') ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
        return point > 0x1f && point <= 0x10ffff && !(point >= 0x7f && point <= 0x9f) ? String.fromCodePoint(point) : ' ';
      }
      return ENTITIES[lower] ?? entity;
    })
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= SEARCH_EXCERPT_MAX) return text;
  const cut = text.slice(0, SEARCH_EXCERPT_MAX - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > SEARCH_EXCERPT_MAX * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

const isType = (value: unknown): value is SearchType =>
  typeof value === 'string' && (SEARCH_TYPES as readonly string[]).includes(value);
const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
const count = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

/**
 * Recherche globale (GET /search). La fonction SQL search_site (paramètres
 * typés, réservée à service_role) ne voit que le publié et paru ; ce service
 * relit en plus chaque destination avec status = 'published' et
 * published_at <= now() (la clé service_role ignore la RLS, règle 2) et
 * écarte toute ligne inattendue. La saisie n'est jamais journalisée.
 */
@Injectable()
export class SearchService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async search(params: SearchParams): Promise<SearchPage> {
    const { data, error } = await this.supabase.rpc('search_site', {
      p_q: params.q,
      p_locale: params.locale,
      p_type: params.type,
      p_limit: params.limit,
      p_offset: (params.page - 1) * params.limit,
    });
    if (error) throw toHttpError(error);
    const response = (data ?? {}) as SearchSiteResponse;

    const rows = (Array.isArray(response.results) ? response.results : []) as SearchSiteRow[];
    const candidates = rows.flatMap((row) => this.toResult(row, params.locale));
    const confirmed = await this.confirmPublished(candidates);
    const results = candidates.filter((r) => confirmed.get(r.type)?.has(r.slug));

    const rawCounts = (response.counts && typeof response.counts === 'object' ? response.counts : {}) as Record<
      string,
      unknown
    >;
    const counts = Object.fromEntries(SEARCH_TYPES.map((t) => [t, count(rawCounts[t])])) as Record<SearchType, number>;
    const total = count(response.total);
    return {
      data: results,
      meta: { page: params.page, limit: params.limit, total, totalPages: Math.ceil(total / params.limit) },
      counts,
    };
  }

  /** Ligne de search_site → résultat public ; toute valeur inattendue est écartée. */
  private toResult(row: SearchSiteRow, requested: Locale): SearchResult[] {
    if (!isType(row.type) || typeof row.slug !== 'string' || !SLUG_PATTERN.test(row.slug)) return [];
    if (typeof row.title !== 'string' || !row.title.trim() || !isLocale(row.locale)) return [];
    const pageType =
      row.type === 'page' && (SEARCHABLE_PAGE_TYPES as readonly unknown[]).includes(row.pageType)
        ? (row.pageType as string)
        : undefined;
    if (row.type === 'page' && !pageType) return [];
    return [
      {
        type: row.type,
        slug: row.slug,
        ...(pageType && { pageType }),
        title: row.title.trim(),
        excerpt: toExcerpt(row.excerpt),
        locale: row.locale,
        fallback: row.locale !== requested,
      },
    ];
  }

  /** Slugs encore publiés et parus, par type (une requête par type présent). */
  private async confirmPublished(results: SearchResult[]): Promise<Map<SearchType, Set<string>>> {
    const byType = new Map<SearchType, string[]>();
    for (const r of results) byType.set(r.type, [...(byType.get(r.type) ?? []), r.slug]);
    const now = nowIso();
    const entries = await Promise.all(
      [...byType].map(async ([type, slugs]) => {
        let query = this.supabase
          .from(SEARCH_TABLES[type])
          .select('slug')
          .in('slug', slugs)
          .eq('status', 'published')
          .lte('published_at', now);
        if (type === 'page') query = query.in('page_type', [...SEARCHABLE_PAGE_TYPES]);
        const { data, error } = await query.returns<{ slug: string }[]>();
        if (error) throw toHttpError(error);
        return [type, new Set((data ?? []).map((r) => r.slug))] as const;
      }),
    );
    return new Map(entries);
  }
}
