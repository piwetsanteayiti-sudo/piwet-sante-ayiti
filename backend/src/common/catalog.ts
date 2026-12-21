import { NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { AuditService } from '../modules/audit/audit.service.js';
import { EditorialStore, type EditorialRow, type PageMeta } from './editorial-store.js';
import {
  NOT_FOUND_MESSAGE,
  nowIso,
  pickTranslation,
  toHttpError,
  type ContentStatus,
  type Localized,
} from './editorial.js';
import type { Locale } from './locale.js';
import type { AdminContext } from './request-context.js';
import { sanitizeRichText } from './sanitize.js';

/**
 * Catalogues traduits à ordre administrable : domaines d'expertise et
 * services (cahier § 7), types de partenaires et axes de collaboration
 * (§ 9.1, 9.2). Même forme de contenu : id, slug, icon, sort_order, status,
 * published_at. Deux formes de traductions :
 *   detailed (défaut) : <libellé>, short_description, description (texte
 *                       riche de la fiche), seo_* ;
 *   simple            : <libellé>, description (texte brut court, sans fiche).
 * Le libellé s'appelle `name` ou `title` selon la table.
 */
export interface CatalogConfig {
  table: string;
  translationTable: string;
  foreignKey: string;
  labelColumn: 'name' | 'title';
  /** Colonnes propres au contenu, en plus des colonnes communes (ex. image_id). */
  extraColumns?: string[];
  /** Nom de la ressource dans le journal d'audit. */
  resource: string;
  /** Forme des traductions (défaut : detailed). */
  variant?: 'detailed' | 'simple';
}

/** Élément de liste publique (cartes § 7.3). */
export interface CatalogEntry extends Localized {
  slug: string;
  icon: string;
  label: string;
  shortDescription: string | null;
}

/** Fiche publique détaillée. */
export interface CatalogDetail extends CatalogEntry {
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

interface PublicTranslationRow {
  locale: Locale;
  label: string;
  short_description: string | null;
  description?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
}

interface PublicRow {
  slug: string;
  icon: string;
  translations: PublicTranslationRow[];
}

/**
 * Lecture publique. service_role ignore la RLS : le statut publié et la date
 * de publication sont filtrés ici (CLAUDE.md règle 2). Colonnes explicites,
 * sans identifiant interne ni statut.
 */
export class CatalogReader {
  constructor(
    private readonly supabase: SupabaseClient,
    private readonly config: CatalogConfig,
  ) {}

  /** Éléments publiés dans l'ordre éditorial (sans traduction : ignorés). */
  async list(locale: Locale): Promise<CatalogEntry[]> {
    const { data, error } = await this.supabase
      .from(this.config.table)
      .select(this.columns([this.summaryColumn]))
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .order('sort_order', { ascending: true })
      .returns<PublicRow[]>();
    if (error) throw toHttpError(error);
    return (data ?? []).flatMap((row) => toEntry(row, locale) ?? []);
  }

  /** Fiche publiée par son slug ; 404 si absente, non publiée ou sans texte. */
  async getBySlug(slug: string, locale: Locale): Promise<CatalogDetail> {
    const { data, error } = await this.supabase
      .from(this.config.table)
      .select(this.columns(['short_description', 'description', 'seo_title', 'seo_description']))
      .eq('slug', slug)
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .maybeSingle<PublicRow>();
    if (error) throw toHttpError(error);
    const entry = data ? toEntry(data, locale) : null;
    if (!data || !entry) throw new NotFoundException(NOT_FOUND_MESSAGE);
    const t = pickTranslation(data.translations, locale)!;
    return {
      ...entry,
      description: t.description ?? null,
      seoTitle: t.seo_title ?? null,
      seoDescription: t.seo_description ?? null,
    };
  }

  /**
   * Résumé des cartes : short_description, ou description (texte brut court)
   * pour un catalogue simple, renvoyée sous le même alias.
   */
  private get summaryColumn(): string {
    return this.config.variant === 'simple' ? 'short_description:description' : 'short_description';
  }

  /** Sélection PostgREST : alias `translations` et `label` (noms communs). */
  private columns(translationFields: string[]): string {
    const { translationTable, labelColumn } = this.config;
    return `slug, icon, translations:${translationTable}(locale, label:${labelColumn}, ${translationFields.join(', ')})`;
  }
}

function toEntry(row: PublicRow, locale: Locale): CatalogEntry | null {
  const t = pickTranslation(row.translations, locale);
  if (!t) return null;
  return {
    slug: row.slug,
    icon: row.icon,
    label: t.label,
    shortDescription: t.short_description,
    locale: t.locale,
    fallback: t.fallback,
  };
}

// -----------------------------------------------------------------------------
// Administration
// -----------------------------------------------------------------------------

interface AdminRow extends EditorialRow {
  slug: string;
  icon: string;
  sort_order: number;
  updated_at: string;
  [column: string]: unknown;
}

interface AdminTranslationRow {
  locale: Locale;
  short_description?: string | null;
  description: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  updated_at: string;
  [column: string]: unknown;
}

/**
 * Traduction administrée ; le libellé garde le nom du module (`name` ou
 * `title`). Catalogue simple : libellé, description et date seulement.
 */
export interface AdminCatalogTranslation {
  locale: Locale;
  shortDescription?: string | null;
  description: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  updatedAt: string;
  [label: string]: unknown;
}

export interface AdminCatalogItem {
  id: string;
  slug: string;
  icon: string;
  sortOrder: number;
  status: ContentStatus;
  publishedAt: string | null;
  updatedAt: string;
  translations: AdminCatalogTranslation[];
  [field: string]: unknown;
}

/** Champs non traduits modifiables (le statut a sa route dédiée). */
export interface CatalogFields {
  slug?: string;
  icon?: string;
  sortOrder?: number;
}

/** Texte d'une langue ; `null` efface un champ facultatif. */
export interface CatalogTranslationInput {
  label: string;
  shortDescription?: string | null;
  description?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
}

/**
 * Administration d'un catalogue : tous statuts, écritures auditées
 * (EditorialStore). La description détaillée est assainie à l'enregistrement
 * (sanitize-html, CLAUDE.md règle 5) ; celle d'un catalogue simple est du
 * texte brut, affiché comme tel. Les rôles sont vérifiés par le contrôleur.
 */
export class CatalogAdmin {
  private readonly store: EditorialStore<AdminRow>;

  constructor(
    supabase: SupabaseClient,
    audit: AuditService,
    private readonly config: CatalogConfig,
  ) {
    const extra = config.extraColumns?.length ? `, ${config.extraColumns.join(', ')}` : '';
    this.store = new EditorialStore<AdminRow>(supabase, audit, {
      table: config.table,
      translationTable: config.translationTable,
      foreignKey: config.foreignKey,
      columns: `id, slug, icon, sort_order, status, published_at, updated_at${extra}`,
      translationColumns:
        config.variant === 'simple'
          ? `locale, ${config.labelColumn}, description, updated_at`
          : `locale, ${config.labelColumn}, short_description, description, seo_title, seo_description, updated_at`,
      resource: config.resource,
    });
  }

  async list(page: number, limit: number, status?: ContentStatus): Promise<{ data: AdminCatalogItem[]; meta: PageMeta }> {
    const result = await this.store.findPage(page, limit, status);
    return { data: result.data.map((row) => this.toAdmin(row)), meta: result.meta };
  }

  async get(id: string): Promise<AdminCatalogItem> {
    return this.toAdmin(await this.store.findById(id));
  }

  async create(admin: AdminContext, fields: CatalogFields & { slug: string; icon: string }): Promise<AdminCatalogItem> {
    return this.toAdmin(await this.store.create(admin, toColumns(fields)));
  }

  async update(admin: AdminContext, id: string, fields: CatalogFields): Promise<AdminCatalogItem> {
    return this.toAdmin(await this.store.update(admin, id, toColumns(fields)));
  }

  async translate(
    admin: AdminContext,
    id: string,
    locale: Locale,
    input: CatalogTranslationInput,
  ): Promise<AdminCatalogItem> {
    const label = { [this.config.labelColumn]: input.label.trim() };
    const values =
      this.config.variant === 'simple'
        ? { ...label, description: input.description?.trim() || null }
        : {
            ...label,
            short_description: input.shortDescription ?? null,
            description: sanitizeRichText(input.description),
            seo_title: input.seoTitle ?? null,
            seo_description: input.seoDescription ?? null,
          };
    return this.toAdmin(await this.store.upsertTranslation(admin, id, locale, values));
  }

  async setStatus(admin: AdminContext, id: string, status: ContentStatus): Promise<AdminCatalogItem> {
    return this.toAdmin(await this.store.setStatus(admin, id, status));
  }

  /** Suppression physique d'un élément jamais publié (matrice, note 2). */
  remove(admin: AdminContext, id: string): Promise<void> {
    return this.store.remove(admin, id);
  }

  private toAdmin(row: AdminRow): AdminCatalogItem {
    const translations = (row[this.config.translationTable] as AdminTranslationRow[] | undefined) ?? [];
    const extra = Object.fromEntries(
      (this.config.extraColumns ?? []).map((column) => [camelCase(column), row[column] ?? null]),
    );
    return {
      id: row.id,
      slug: row.slug,
      icon: row.icon,
      sortOrder: row.sort_order,
      status: row.status,
      publishedAt: row.published_at,
      updatedAt: row.updated_at,
      ...extra,
      translations: translations.map((t) =>
        this.config.variant === 'simple'
          ? {
              locale: t.locale,
              [this.config.labelColumn]: t[this.config.labelColumn],
              description: t.description,
              updatedAt: t.updated_at,
            }
          : {
              locale: t.locale,
              [this.config.labelColumn]: t[this.config.labelColumn],
              shortDescription: t.short_description ?? null,
              description: t.description,
              seoTitle: t.seo_title ?? null,
              seoDescription: t.seo_description ?? null,
              updatedAt: t.updated_at,
            },
      ),
    };
  }
}

function toColumns(fields: CatalogFields): Record<string, unknown> {
  return {
    ...(fields.slug !== undefined && { slug: fields.slug }),
    ...(fields.icon !== undefined && { icon: fields.icon }),
    ...(fields.sortOrder !== undefined && { sort_order: fields.sortOrder }),
  };
}

const camelCase = (column: string) => column.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
