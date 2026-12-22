import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { AuditService } from '../modules/audit/audit.service.js';
import {
  NOT_FOUND_MESSAGE,
  REFERENCE_LOCALE,
  nowIso,
  toHttpError,
  type ContentStatus,
} from './editorial.js';
import type { Locale } from './locale.js';
import type { AdminContext } from './request-context.js';

/** Description d'un contenu éditorial et de sa table de traductions. */
export interface EditorialTableConfig {
  /** Table du contenu (schéma public). */
  table: string;
  /** Table des traductions. */
  translationTable: string;
  /** Colonne de la table des traductions qui pointe vers le contenu. */
  foreignKey: string;
  /** Colonnes du contenu renvoyées à l'administration (liste explicite). */
  columns: string;
  /** Colonnes des traductions renvoyées à l'administration (liste explicite). */
  translationColumns: string;
  /** Nom de la ressource dans le journal d'audit (ex. « pages »). */
  resource: string;
  /** Ordre des listes d'administration (défaut : sort_order croissant). */
  orderBy?: { column: string; ascending: boolean };
  /** Colonne de la recherche `q` des listes (défaut : slug). */
  searchColumn?: string;
  /** Colonnes de tri acceptées (défaut : updated_at, created_at, published_at, sort_order, slug). */
  sortable?: readonly string[];
  /** false : la table n'a pas de colonne published_at (ex. navigation). */
  hasPublishedAt?: boolean;
}

/** Recherche et tri des listes d'administration (AdminListQueryDto). */
export interface ListOptions {
  q?: string;
  sort?: string;
  order?: 'asc' | 'desc';
}

const DEFAULT_SORTABLE = ['updated_at', 'created_at', 'published_at', 'sort_order', 'slug'];

/**
 * Motif ILIKE « contient » : %, _ et \ de la saisie sont échappés, la valeur
 * est passée en paramètre lié (jamais concaténée dans une requête).
 */
export function containsPattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Ligne de contenu telle que lue par l'administration. */
export interface EditorialRow {
  id: string;
  status: ContentStatus;
  published_at: string | null;
  [column: string]: unknown;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * Opérations d'administration communes aux contenus traduits : lecture (tous
 * statuts), modification des champs non traduits, création ou modification
 * d'une traduction, changement de statut. Chaque écriture est auditée.
 *
 * Les droits (rôles) sont vérifiés par les contrôleurs ; ce magasin garantit
 * l'existence de la ressource (404), des colonnes explicites et des erreurs
 * de base de données sans détail (toHttpError).
 */
export class EditorialStore<Row extends EditorialRow = EditorialRow> {
  constructor(
    protected readonly supabase: SupabaseClient,
    protected readonly audit: AuditService,
    readonly config: EditorialTableConfig,
  ) {}

  private get selectWithTranslations(): string {
    const { columns, translationTable, translationColumns } = this.config;
    return `${columns}, ${translationTable}(${translationColumns})`;
  }

  private get order(): { column: string; ascending: boolean } {
    return this.config.orderBy ?? { column: 'sort_order', ascending: true };
  }

  /** Tous les contenus (tous statuts), triés par ordre éditorial. */
  async findAll(): Promise<Row[]> {
    const { data, error } = await this.supabase
      .from(this.config.table)
      .select(this.selectWithTranslations)
      .order(this.order.column, { ascending: this.order.ascending })
      .returns<Row[]>();
    if (error) throw toHttpError(error);
    return data ?? [];
  }

  /**
   * Liste paginée (limit ≤ 50, contrôlé par le DTO), filtrable par statut,
   * recherche dans l'identifiant et tri sur une colonne autorisée.
   */
  async findPage(
    page: number,
    limit: number,
    status?: ContentStatus,
    options: ListOptions = {},
  ): Promise<{ data: Row[]; meta: PageMeta }> {
    const from = (page - 1) * limit;
    const order = this.listOrder(options);
    let query = this.supabase
      .from(this.config.table)
      .select(this.selectWithTranslations, { count: 'exact' });
    if (status) query = query.eq('status', status);
    const q = options.q?.trim();
    if (q) query = query.ilike(this.config.searchColumn ?? 'slug', containsPattern(q));
    const { data, error, count } = await query
      .order(order.column, { ascending: order.ascending })
      .order('id', { ascending: true })
      .range(from, from + limit - 1)
      .returns<Row[]>();
    if (error) throw toHttpError(error);
    const total = count ?? 0;
    return { data: data ?? [], meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  private listOrder(options: ListOptions): { column: string; ascending: boolean } {
    if (!options.sort) return this.order;
    const sortable = this.config.sortable ?? DEFAULT_SORTABLE;
    if (!sortable.includes(options.sort)) throw new BadRequestException('Tri non disponible pour ce contenu');
    return { column: options.sort, ascending: options.order !== 'desc' };
  }

  async findById(id: string): Promise<Row> {
    const { data, error } = await this.supabase
      .from(this.config.table)
      .select(this.selectWithTranslations)
      .eq('id', id)
      .maybeSingle<Row>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return data;
  }

  /** Crée un contenu à l'état initial « brouillon » (statut imposé ici). */
  async create(admin: AdminContext, values: Record<string, unknown>): Promise<Row> {
    const { data, error } = await this.supabase
      .from(this.config.table)
      .insert({ ...values, status: 'draft' })
      .select(this.config.columns)
      .single<Row>();
    if (error) throw toHttpError(error);
    await this.audit.record(admin, `${this.config.resource}.create`, this.config.resource, data.id, {
      fields: Object.keys(values),
    });
    return this.findById(data.id);
  }

  /** Modifie les champs non traduits fournis (jamais le statut : route dédiée). */
  async update(admin: AdminContext, id: string, values: Record<string, unknown>): Promise<Row> {
    const fields = Object.keys(values);
    if (fields.length === 0) return this.findById(id);
    const { data, error } = await this.supabase
      .from(this.config.table)
      .update(values)
      .eq('id', id)
      .select('id')
      .maybeSingle<{ id: string }>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    await this.audit.record(admin, `${this.config.resource}.update`, this.config.resource, id, { fields });
    return this.findById(id);
  }

  /** Crée ou remplace la traduction d'une langue. */
  async upsertTranslation(
    admin: AdminContext,
    id: string,
    locale: Locale,
    values: Record<string, unknown>,
  ): Promise<Row> {
    await this.findById(id);
    const { foreignKey, translationTable } = this.config;
    const { error } = await this.supabase
      .from(translationTable)
      .upsert({ ...values, [foreignKey]: id, locale }, { onConflict: `${foreignKey},locale` });
    if (error) throw toHttpError(error);
    await this.audit.record(admin, `${this.config.resource}.translate`, this.config.resource, id, {
      locale,
      fields: Object.keys(values),
    });
    return this.findById(id);
  }

  /**
   * Change le statut. Publier exige la traduction de référence (sinon le
   * public ne verrait rien) et fixe published_at à la première publication.
   * `check` permet d'ajouter une règle propre au contenu (ex. hiérarchie).
   * `options.publishedAt` (actualités) impose la date de parution, y compris
   * future (programmation) ; le contrôleur en réserve l'usage aux rôles qui
   * publient.
   */
  async setStatus(
    admin: AdminContext,
    id: string,
    status: ContentStatus,
    check?: (row: Row) => Promise<void> | void,
    options: { publishedAt?: string } = {},
  ): Promise<Row> {
    const row = await this.findById(id);
    if (row.status === status) return row;

    if (status === 'published') {
      const translations = row[this.config.translationTable] as { locale: Locale }[] | undefined;
      if (!translations?.some((t) => t.locale === REFERENCE_LOCALE)) {
        throw new ConflictException('La traduction française est requise avant publication');
      }
    }
    await check?.(row);

    const values: Record<string, unknown> = { status };
    if (status === 'published' && this.config.hasPublishedAt !== false) {
      if (options.publishedAt) values.published_at = options.publishedAt;
      else if (!row.published_at) values.published_at = nowIso();
    }

    const { error } = await this.supabase.from(this.config.table).update(values).eq('id', id);
    if (error) throw toHttpError(error);
    await this.audit.record(admin, `${this.config.resource}.status`, this.config.resource, id, {
      from: row.status,
      to: status,
      ...(options.publishedAt ? { publishedAt: options.publishedAt } : {}),
    });
    return this.findById(id);
  }
}
