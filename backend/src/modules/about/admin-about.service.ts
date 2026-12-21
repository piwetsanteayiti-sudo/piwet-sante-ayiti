import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { EditorialStore, type EditorialRow } from '../../common/editorial-store.js';
import type { ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import type {
  CreateGovernanceBodyDto,
  CreateValueDto,
  GovernanceTranslationDto,
  UpdateGovernanceBodyDto,
  UpdateValueDto,
  ValueTranslationDto,
} from './dto/admin-about.dto.js';

interface ValueRow extends EditorialRow {
  code: string;
  icon: string;
  sort_order: number;
  updated_at: string;
  value_translations: { locale: Locale; label: string; description: string | null; updated_at: string }[];
}

interface GovernanceBodyRow extends EditorialRow {
  code: string;
  parent_id: string | null;
  sort_order: number;
  updated_at: string;
  governance_translations: {
    locale: Locale;
    name: string;
    role: string | null;
    description: string | null;
    updated_at: string;
  }[];
}

const common = (row: EditorialRow & { code: string; sort_order: number; updated_at: string }) => ({
  id: row.id,
  code: row.code,
  sortOrder: row.sort_order,
  status: row.status,
  publishedAt: row.published_at,
  updatedAt: row.updated_at,
});

const toAdminValue = (row: ValueRow) => ({
  ...common(row),
  icon: row.icon,
  translations: (row.value_translations ?? []).map((t) => ({
    locale: t.locale,
    label: t.label,
    description: t.description,
    updatedAt: t.updated_at,
  })),
});

const toAdminGovernanceBody = (row: GovernanceBodyRow) => ({
  ...common(row),
  parentId: row.parent_id,
  translations: (row.governance_translations ?? []).map((t) => ({
    locale: t.locale,
    name: t.name,
    role: t.role,
    description: t.description,
    updatedAt: t.updated_at,
  })),
});

export type AdminValue = ReturnType<typeof toAdminValue>;
export type AdminGovernanceBody = ReturnType<typeof toAdminGovernanceBody>;

/** Administration de la page À propos : valeurs et gouvernance (/admin/about). */
@Injectable()
export class AdminAboutService {
  private readonly values: EditorialStore<ValueRow>;
  private readonly bodies: EditorialStore<GovernanceBodyRow>;

  constructor(@Inject(SUPABASE_CLIENT) supabase: SupabaseClient, audit: AuditService) {
    this.values = new EditorialStore<ValueRow>(supabase, audit, {
      table: 'institution_values',
      translationTable: 'value_translations',
      foreignKey: 'value_id',
      columns: 'id, code, icon, sort_order, status, published_at, updated_at',
      translationColumns: 'locale, label, description, updated_at',
      resource: 'institution_values',
    });
    this.bodies = new EditorialStore<GovernanceBodyRow>(supabase, audit, {
      table: 'governance_bodies',
      translationTable: 'governance_translations',
      foreignKey: 'body_id',
      columns: 'id, code, parent_id, sort_order, status, published_at, updated_at',
      translationColumns: 'locale, name, role, description, updated_at',
      resource: 'governance_bodies',
    });
  }

  /** Vue d'ensemble pour l'administration : tous statuts. */
  async overview(): Promise<{ values: AdminValue[]; governance: AdminGovernanceBody[] }> {
    const [values, bodies] = await Promise.all([this.values.findAll(), this.bodies.findAll()]);
    return { values: values.map(toAdminValue), governance: bodies.map(toAdminGovernanceBody) };
  }

  // --- Valeurs ---------------------------------------------------------------

  async getValue(id: string): Promise<AdminValue> {
    return toAdminValue(await this.values.findById(id));
  }

  async createValue(admin: AdminContext, dto: CreateValueDto): Promise<AdminValue> {
    return toAdminValue(
      await this.values.create(admin, {
        code: dto.code,
        icon: dto.icon,
        ...(dto.sortOrder !== undefined && { sort_order: dto.sortOrder }),
      }),
    );
  }

  async updateValue(admin: AdminContext, id: string, dto: UpdateValueDto): Promise<AdminValue> {
    return toAdminValue(
      await this.values.update(admin, id, {
        ...(dto.icon !== undefined && { icon: dto.icon }),
        ...(dto.sortOrder !== undefined && { sort_order: dto.sortOrder }),
      }),
    );
  }

  async translateValue(
    admin: AdminContext,
    id: string,
    locale: Locale,
    dto: ValueTranslationDto,
  ): Promise<AdminValue> {
    return toAdminValue(
      await this.values.upsertTranslation(admin, id, locale, {
        label: dto.label.trim(),
        description: dto.description ?? null,
      }),
    );
  }

  async setValueStatus(admin: AdminContext, id: string, status: ContentStatus): Promise<AdminValue> {
    return toAdminValue(await this.values.setStatus(admin, id, status));
  }

  // --- Gouvernance -----------------------------------------------------------

  async getBody(id: string): Promise<AdminGovernanceBody> {
    return toAdminGovernanceBody(await this.bodies.findById(id));
  }

  async createBody(admin: AdminContext, dto: CreateGovernanceBodyDto): Promise<AdminGovernanceBody> {
    if (dto.parentId) await this.bodies.findById(dto.parentId);
    return toAdminGovernanceBody(
      await this.bodies.create(admin, {
        code: dto.code,
        parent_id: dto.parentId ?? null,
        ...(dto.sortOrder !== undefined && { sort_order: dto.sortOrder }),
      }),
    );
  }

  async updateBody(admin: AdminContext, id: string, dto: UpdateGovernanceBodyDto): Promise<AdminGovernanceBody> {
    if (dto.parentId !== undefined) {
      const all = await this.bodies.findAll();
      assertValidParent(all, id, dto.parentId);
      const parent = dto.parentId ? all.find((b) => b.id === dto.parentId) : null;
      const self = all.find((b) => b.id === id);
      // Un organe publié ne peut pas passer sous un parent non publié.
      if (self?.status === 'published' && parent && parent.status !== 'published') {
        throw new ConflictException("L'organe parent doit être publié");
      }
    }
    return toAdminGovernanceBody(
      await this.bodies.update(admin, id, {
        ...(dto.parentId !== undefined && { parent_id: dto.parentId }),
        ...(dto.sortOrder !== undefined && { sort_order: dto.sortOrder }),
      }),
    );
  }

  async translateBody(
    admin: AdminContext,
    id: string,
    locale: Locale,
    dto: GovernanceTranslationDto,
  ): Promise<AdminGovernanceBody> {
    return toAdminGovernanceBody(
      await this.bodies.upsertTranslation(admin, id, locale, {
        name: dto.name.trim(),
        role: dto.role ?? null,
        description: dto.description ?? null,
      }),
    );
  }

  /**
   * Hiérarchie cohérente pour le public : publier exige un parent publié ;
   * retirer un organe de la publication exige qu'aucun enfant ne soit publié.
   */
  async setBodyStatus(admin: AdminContext, id: string, status: ContentStatus): Promise<AdminGovernanceBody> {
    return toAdminGovernanceBody(
      await this.bodies.setStatus(admin, id, status, async (row) => {
        const all = await this.bodies.findAll();
        if (status === 'published' && row.parent_id) {
          const parent = all.find((b) => b.id === row.parent_id);
          if (parent?.status !== 'published') {
            throw new ConflictException("L'organe parent doit être publié");
          }
        }
        if (row.status === 'published' && status !== 'published') {
          if (all.some((b) => b.parent_id === id && b.status === 'published')) {
            throw new ConflictException('Des organes rattachés sont encore publiés');
          }
        }
      }),
    );
  }
}

/** Refuse un parent inconnu, l'organe lui-même ou l'un de ses descendants (cycle). */
export function assertValidParent(
  all: { id: string; parent_id: string | null }[],
  id: string,
  parentId: string | null,
): void {
  if (parentId === null) return;
  const byId = new Map(all.map((b) => [b.id, b]));
  if (!byId.has(parentId)) throw new BadRequestException('Organe parent inconnu');
  let current: string | null = parentId;
  for (let depth = 0; current !== null && depth <= all.length; depth++) {
    if (current === id) throw new BadRequestException('Hiérarchie invalide');
    current = byId.get(current)?.parent_id ?? null;
  }
}
