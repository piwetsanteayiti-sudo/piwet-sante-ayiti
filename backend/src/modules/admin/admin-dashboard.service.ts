import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { PageMeta } from '../../common/editorial-store.js';
import { CONTENT_STATUSES, toHttpError, type ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { ADMIN_CONTENT_RESOURCES, PRIVATE_SCHEMA, type AdminContentResource } from './admin.constants.js';

const CONTACT_STATUSES = ['new', 'in_progress', 'handled', 'archived'] as const;
type ContactStatus = (typeof CONTACT_STATUSES)[number];

type StatusCounts = Record<ContentStatus, number> & { total: number };

export interface AdminDashboard {
  content: Record<AdminContentResource, StatusCounts>;
  translations: { incomplete: number; byResource: Record<AdminContentResource, number> };
  /** Messages de contact par état : Administrateur seulement (matrice note 10). */
  messages?: Record<ContactStatus, number> & { total: number };
}

export interface TranslationGap {
  resource: AdminContentResource;
  id: string;
  ref: string | null;
  status: ContentStatus;
  missing: Locale[];
}

/**
 * Tableau de bord (§ 11.1) et liste des traductions manquantes. Uniquement
 * des nombres et des identifiants (slug, code ou route) : aucun texte.
 */
@Injectable()
export class AdminDashboardService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async summary(admin: AdminContext): Promise<AdminDashboard> {
    const [counts, gaps] = await Promise.all([this.counts(), this.gaps()]);

    const content = Object.fromEntries(
      ADMIN_CONTENT_RESOURCES.map((resource) => [resource, emptyCounts()]),
    ) as Record<AdminContentResource, StatusCounts>;
    const messages = { new: 0, in_progress: 0, handled: 0, archived: 0, total: 0 };
    for (const row of counts) {
      const total = Number(row.total);
      if (row.resource === 'contact_messages') {
        if ((CONTACT_STATUSES as readonly string[]).includes(row.status)) {
          messages[row.status as ContactStatus] += total;
          messages.total += total;
        }
        continue;
      }
      const target = content[row.resource as AdminContentResource];
      if (!target || !(CONTENT_STATUSES as readonly string[]).includes(row.status)) continue;
      target[row.status as ContentStatus] += total;
      target.total += total;
    }

    const byResource = Object.fromEntries(ADMIN_CONTENT_RESOURCES.map((r) => [r, 0])) as Record<
      AdminContentResource,
      number
    >;
    for (const gap of gaps) byResource[gap.resource] = (byResource[gap.resource] ?? 0) + 1;

    return {
      content,
      translations: { incomplete: gaps.length, byResource },
      ...(admin.role === 'admin' && { messages }),
    };
  }

  async translationGaps(
    page: number,
    limit: number,
    resource?: AdminContentResource,
  ): Promise<{ data: TranslationGap[]; meta: PageMeta }> {
    const gaps = await this.gaps(resource);
    const from = (page - 1) * limit;
    return {
      data: gaps.slice(from, from + limit),
      meta: { page, limit, total: gaps.length, totalPages: Math.ceil(gaps.length / limit) },
    };
  }

  private async counts(): Promise<{ resource: string; status: string; total: number }[]> {
    const { data, error } = await this.supabase.schema(PRIVATE_SCHEMA).rpc('admin_content_counts');
    if (error) throw toHttpError(error);
    return (data ?? []) as { resource: string; status: string; total: number }[];
  }

  private async gaps(resource?: AdminContentResource): Promise<TranslationGap[]> {
    const { data, error } = await this.supabase
      .schema(PRIVATE_SCHEMA)
      .rpc('translation_gaps', { p_resource: resource ?? null });
    if (error) throw toHttpError(error);
    return (data ?? []) as TranslationGap[];
  }
}

function emptyCounts(): StatusCounts {
  return { draft: 0, review: 0, published: 0, archived: 0, total: 0 };
}
