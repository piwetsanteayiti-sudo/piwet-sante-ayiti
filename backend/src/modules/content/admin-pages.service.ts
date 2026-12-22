import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { EditorialStore, type EditorialRow, type ListOptions, type PageMeta } from '../../common/editorial-store.js';
import type { ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { sanitizeRichText } from '../../common/sanitize.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import type { CreatePageDto, PageTranslationDto, UpdatePageDto } from './dto/admin-page.dto.js';
import type { PageType } from './pages.service.js';

interface PageRow extends EditorialRow {
  slug: string;
  page_type: PageType;
  sort_order: number;
  updated_at: string;
  page_translations: {
    locale: Locale;
    title: string;
    summary: string | null;
    body: string | null;
    seo_title: string | null;
    seo_description: string | null;
    updated_at: string;
  }[];
}

export interface AdminPage {
  id: string;
  slug: string;
  pageType: PageType;
  sortOrder: number;
  status: ContentStatus;
  publishedAt: string | null;
  updatedAt: string;
  translations: {
    locale: Locale;
    title: string;
    summary: string | null;
    body: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    updatedAt: string;
  }[];
}

/** Administration des pages institutionnelles (/admin/pages). */
@Injectable()
export class AdminPagesService {
  private readonly store: EditorialStore<PageRow>;

  constructor(@Inject(SUPABASE_CLIENT) supabase: SupabaseClient, audit: AuditService) {
    this.store = new EditorialStore<PageRow>(supabase, audit, {
      table: 'pages',
      translationTable: 'page_translations',
      foreignKey: 'page_id',
      columns: 'id, slug, page_type, sort_order, status, published_at, updated_at',
      translationColumns: 'locale, title, summary, body, seo_title, seo_description, updated_at',
      resource: 'pages',
    });
  }

  async list(
    page: number,
    limit: number,
    status?: ContentStatus,
    options: ListOptions = {},
  ): Promise<{ data: AdminPage[]; meta: PageMeta }> {
    const result = await this.store.findPage(page, limit, status, options);
    return { data: result.data.map(toAdminPage), meta: result.meta };
  }

  async get(id: string): Promise<AdminPage> {
    return toAdminPage(await this.store.findById(id));
  }

  async create(admin: AdminContext, dto: CreatePageDto): Promise<AdminPage> {
    return toAdminPage(
      await this.store.create(admin, {
        slug: dto.slug,
        page_type: dto.pageType,
        ...(dto.sortOrder !== undefined && { sort_order: dto.sortOrder }),
      }),
    );
  }

  async update(admin: AdminContext, id: string, dto: UpdatePageDto): Promise<AdminPage> {
    return toAdminPage(
      await this.store.update(admin, id, {
        ...(dto.slug !== undefined && { slug: dto.slug }),
        ...(dto.pageType !== undefined && { page_type: dto.pageType }),
        ...(dto.sortOrder !== undefined && { sort_order: dto.sortOrder }),
      }),
    );
  }

  async translate(admin: AdminContext, id: string, locale: Locale, dto: PageTranslationDto): Promise<AdminPage> {
    return toAdminPage(
      await this.store.upsertTranslation(admin, id, locale, {
        title: dto.title.trim(),
        summary: dto.summary ?? null,
        body: sanitizeRichText(dto.body),
        seo_title: dto.seoTitle ?? null,
        seo_description: dto.seoDescription ?? null,
      }),
    );
  }

  async setStatus(admin: AdminContext, id: string, status: ContentStatus): Promise<AdminPage> {
    return toAdminPage(await this.store.setStatus(admin, id, status));
  }
}

function toAdminPage(row: PageRow): AdminPage {
  return {
    id: row.id,
    slug: row.slug,
    pageType: row.page_type,
    sortOrder: row.sort_order,
    status: row.status,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    translations: (row.page_translations ?? []).map((t) => ({
      locale: t.locale,
      title: t.title,
      summary: t.summary,
      body: t.body,
      seoTitle: t.seo_title,
      seoDescription: t.seo_description,
      updatedAt: t.updated_at,
    })),
  };
}
