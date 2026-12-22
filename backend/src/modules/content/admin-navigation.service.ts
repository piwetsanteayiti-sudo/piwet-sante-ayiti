import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { EditorialStore, type EditorialRow, type ListOptions, type PageMeta } from '../../common/editorial-store.js';
import { toHttpError, type ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import type { CreateNavigationDto, NavigationTranslationDto, UpdateNavigationDto } from './dto/admin-navigation.dto.js';

interface NavigationRow extends EditorialRow {
  parent_id: string | null;
  route: string | null;
  sort_order: number;
  visible: boolean;
  updated_at: string;
  navigation_translations: { locale: Locale; label: string; updated_at: string }[];
}

export interface AdminNavigationItem {
  id: string;
  parentId: string | null;
  route: string | null;
  sortOrder: number;
  visible: boolean;
  status: ContentStatus;
  updatedAt: string;
  translations: { locale: Locale; label: string; updatedAt: string }[];
}

/**
 * Administration du menu (/admin/navigation, cahier § 11.1 et § 16.2) :
 * intitulé (traductions), ordre, sous-menus (deux niveaux), visibilité et
 * destination. Aucune suppression physique : archiver.
 */
@Injectable()
export class AdminNavigationService {
  private readonly store: EditorialStore<NavigationRow>;

  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient, audit: AuditService) {
    this.store = new EditorialStore<NavigationRow>(supabase, audit, {
      table: 'navigation_items',
      translationTable: 'navigation_translations',
      foreignKey: 'item_id',
      columns: 'id, parent_id, route, sort_order, visible, status, updated_at',
      translationColumns: 'locale, label, updated_at',
      resource: 'navigation',
      searchColumn: 'route',
      sortable: ['sort_order', 'updated_at', 'created_at'],
      hasPublishedAt: false,
    });
  }

  async list(
    page: number,
    limit: number,
    status?: ContentStatus,
    options: ListOptions = {},
  ): Promise<{ data: AdminNavigationItem[]; meta: PageMeta }> {
    const { data, meta } = await this.store.findPage(page, limit, status, options);
    return { data: data.map(toAdmin), meta };
  }

  async get(id: string): Promise<AdminNavigationItem> {
    return toAdmin(await this.store.findById(id));
  }

  async create(admin: AdminContext, dto: CreateNavigationDto): Promise<AdminNavigationItem> {
    if (dto.parentId) await this.assertParent(dto.parentId);
    return toAdmin(await this.store.create(admin, toColumns(dto)));
  }

  async update(admin: AdminContext, id: string, dto: UpdateNavigationDto): Promise<AdminNavigationItem> {
    await this.store.findById(id);
    if (dto.parentId) {
      if (dto.parentId === id) throw new ConflictException('Une entrée ne peut pas être son propre parent');
      await this.assertParent(dto.parentId);
      if (await this.hasChildren(id)) {
        throw new ConflictException('Une entrée qui a des sous-menus reste au premier niveau');
      }
    }
    return toAdmin(await this.store.update(admin, id, toColumns(dto)));
  }

  async translate(
    admin: AdminContext,
    id: string,
    locale: Locale,
    dto: NavigationTranslationDto,
  ): Promise<AdminNavigationItem> {
    return toAdmin(await this.store.upsertTranslation(admin, id, locale, { label: dto.label.trim() }));
  }

  /**
   * Publier exige le libellé français (EditorialStore). Retirer du site une
   * entrée dont des sous-menus sont publiés est refusé : ils deviendraient
   * orphelins.
   */
  async setStatus(admin: AdminContext, id: string, status: ContentStatus): Promise<AdminNavigationItem> {
    return toAdmin(
      await this.store.setStatus(admin, id, status, async (row) => {
        if (row.status === 'published' && status !== 'published' && (await this.hasChildren(id, 'published'))) {
          throw new ConflictException('Retirez d’abord les sous-menus publiés de cette entrée');
        }
      }),
    );
  }

  /** Parent existant, non archivé et de premier niveau (menu à deux niveaux). */
  private async assertParent(parentId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from('navigation_items')
      .select('id, parent_id, status')
      .eq('id', parentId)
      .maybeSingle<{ id: string; parent_id: string | null; status: ContentStatus }>();
    if (error) throw toHttpError(error);
    if (!data || data.status === 'archived') throw new ConflictException('Menu parent introuvable ou archivé');
    if (data.parent_id) throw new ConflictException('Le menu n’a que deux niveaux');
  }

  private async hasChildren(id: string, status?: ContentStatus): Promise<boolean> {
    let query = this.supabase.from('navigation_items').select('id').eq('parent_id', id);
    if (status) query = query.eq('status', status);
    const { data, error } = await query.limit(1).returns<{ id: string }[]>();
    if (error) throw toHttpError(error);
    return (data ?? []).length > 0;
  }
}

function toColumns(dto: CreateNavigationDto): Record<string, unknown> {
  return {
    ...(dto.parentId !== undefined && { parent_id: dto.parentId }),
    ...(dto.route !== undefined && { route: dto.route }),
    ...(dto.sortOrder !== undefined && { sort_order: dto.sortOrder }),
    ...(dto.visible !== undefined && { visible: dto.visible }),
  };
}

function toAdmin(row: NavigationRow): AdminNavigationItem {
  return {
    id: row.id,
    parentId: row.parent_id,
    route: row.route,
    sortOrder: row.sort_order,
    visible: row.visible,
    status: row.status,
    updatedAt: row.updated_at,
    translations: (row.navigation_translations ?? []).map((t) => ({
      locale: t.locale,
      label: t.label,
      updatedAt: t.updated_at,
    })),
  };
}
