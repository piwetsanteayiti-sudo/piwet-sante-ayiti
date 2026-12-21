import { ConflictException, ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { EditorialStore, type EditorialRow, type PageMeta } from '../../common/editorial-store.js';
import { REFERENCE_LOCALE, toHttpError, type ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { sanitizeRichText } from '../../common/sanitize.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import { MediaService, type MediaRow } from '../media/media.service.js';
import type {
  CreatePublicationDto,
  PublicationTranslationDto,
  UpdatePublicationDto,
} from './dto/publications.dto.js';
import { PUBLICATION_STORE, type PublicationType } from './publications.config.js';

interface AdminTranslationRow {
  locale: Locale;
  title: string;
  summary: string | null;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
}

interface AdminRow extends EditorialRow {
  slug: string;
  type: PublicationType;
  publication_date: string;
  authors: string;
  keywords: string[];
  doi: string | null;
  license: string | null;
  cover_id: string | null;
  pdf_id: string | null;
  created_at: string;
  updated_at: string;
  publication_translations?: AdminTranslationRow[];
}

export interface AdminPublication {
  id: string;
  slug: string;
  type: PublicationType;
  publicationDate: string;
  authors: string;
  keywords: string[];
  doi: string | null;
  license: string | null;
  coverId: string | null;
  pdfId: string | null;
  status: ContentStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  translations: {
    locale: Locale;
    title: string;
    summary: string | null;
    description: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    updatedAt: string;
  }[];
}

/** Correspondance des champs du DTO vers les colonnes (liste fermée). */
const FIELD_COLUMNS = {
  slug: 'slug',
  type: 'type',
  publicationDate: 'publication_date',
  authors: 'authors',
  keywords: 'keywords',
  doi: 'doi',
  license: 'license',
  coverId: 'cover_id',
  pdfId: 'pdf_id',
} as const;

/**
 * Administration des publications (/admin/publications). Règles : matrice
 * « Publications » et note 4 — publier et dépublier sont réservés à
 * l'Administrateur (menace M21) ; l'Éditeur crée, modifie et archive. La
 * publication rend publics le PDF et la couverture (note 8), la
 * dépublication et l'archivage les ramènent dans le bucket privé (M15).
 */
@Injectable()
export class AdminPublicationsService {
  private readonly logger = new Logger(AdminPublicationsService.name);
  private readonly store: EditorialStore<AdminRow>;

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    audit: AuditService,
    private readonly media: MediaService,
  ) {
    this.store = new EditorialStore<AdminRow>(supabase, audit, PUBLICATION_STORE);
  }

  async list(page: number, limit: number, status?: ContentStatus): Promise<{ data: AdminPublication[]; meta: PageMeta }> {
    const { data, meta } = await this.store.findPage(page, limit, status);
    return { data: data.map(toAdmin), meta };
  }

  async get(id: string): Promise<AdminPublication> {
    return toAdmin(await this.store.findById(id));
  }

  async create(admin: AdminContext, dto: CreatePublicationDto): Promise<AdminPublication> {
    await this.assertMedia(dto);
    return toAdmin(await this.store.create(admin, toColumns(dto)));
  }

  async update(admin: AdminContext, id: string, dto: UpdatePublicationDto): Promise<AdminPublication> {
    const row = await this.store.findById(id);
    const changesFiles =
      (dto.coverId !== undefined && dto.coverId !== row.cover_id) ||
      (dto.pdfId !== undefined && dto.pdfId !== row.pdf_id);
    // Les fichiers d'une publication en ligne ne changent pas sans dépublier :
    // le nouveau fichier serait privé, l'ancien resterait public.
    if (changesFiles && row.status === 'published') {
      throw new ConflictException('Dépubliez la publication avant de changer ses fichiers');
    }
    await this.assertMedia(dto);
    return toAdmin(await this.store.update(admin, id, toColumns(dto)));
  }

  async translate(admin: AdminContext, id: string, locale: Locale, dto: PublicationTranslationDto): Promise<AdminPublication> {
    const values: Record<string, unknown> = { title: dto.title };
    if (dto.summary !== undefined) values.summary = dto.summary?.trim() || null;
    if (dto.description !== undefined) values.description = sanitizeRichText(dto.description);
    if (dto.seoTitle !== undefined) values.seo_title = dto.seoTitle?.trim() || null;
    if (dto.seoDescription !== undefined) values.seo_description = dto.seoDescription?.trim() || null;
    return toAdmin(await this.store.upsertTranslation(admin, id, locale, values));
  }

  /**
   * Publier, dépublier : Administrateur. Archiver, passer en brouillon ou en
   * révision une publication non publiée : Éditeur et Administrateur.
   */
  async setStatus(admin: AdminContext, id: string, status: ContentStatus): Promise<AdminPublication> {
    const row = await this.store.findById(id);
    if (row.status === status) return toAdmin(row);
    const touchesPublished = status === 'published' || (row.status === 'published' && status !== 'archived');
    if (touchesPublished && admin.role !== 'admin') throw new ForbiddenException('Accès refusé');

    if (status === 'published') return toAdmin(await this.publish(admin, row));

    const updated = await this.store.setStatus(admin, id, status);
    if (row.status === 'published') await this.releaseFiles(admin, row);
    return toAdmin(updated);
  }

  /**
   * Publication : PDF requis et texte français présent, fichiers déplacés vers
   * les buckets publics, puis statut. Si le statut échoue, les fichiers
   * déplacés reviennent dans le bucket privé.
   */
  private async publish(admin: AdminContext, row: AdminRow): Promise<AdminRow> {
    if (!row.pdf_id) throw new ConflictException('Le PDF est requis avant publication');
    if (!row.publication_translations?.some((t) => t.locale === REFERENCE_LOCALE)) {
      throw new ConflictException('La traduction française est requise avant publication');
    }
    const pdf = await this.media.assertKind(row.pdf_id, 'pdf');
    const files: MediaRow[] = [pdf];
    if (row.cover_id) files.push(await this.media.assertKind(row.cover_id, 'image'));

    const moved = await this.media.publish(admin, files);
    try {
      return await this.store.setStatus(admin, row.id, 'published');
    } catch (error) {
      await this.media.unpublish(admin, moved).catch(() => this.logger.error(`Fichiers de la publication ${row.id} à replacer`));
      throw error;
    }
  }

  /**
   * Après dépublication ou archivage : chaque fichier revient dans le bucket
   * privé, sauf s'il sert encore à un autre contenu publié. Un échec est
   * journalisé et renvoie une erreur 500 (le fichier reste public ; la
   * vérification 8 de 99_verifications.sql le signale).
   */
  private async releaseFiles(admin: AdminContext, row: AdminRow): Promise<void> {
    const ids = [row.pdf_id, row.cover_id].filter((id): id is string => !!id);
    const media = await this.media.findByIds(ids);
    const release: MediaRow[] = [];
    for (const id of ids) {
      const file = media.get(id);
      if (file && !(await this.isUsedElsewhere(id, row.id))) release.push(file);
    }
    try {
      await this.media.unpublish(admin, release);
    } catch (error) {
      this.logger.error(`Fichiers de la publication ${row.id} restés publics`);
      throw error;
    }
  }

  /** Le média sert-il à un autre contenu publié (publication, domaine, fondateur) ? */
  private async isUsedElsewhere(mediaId: string, publicationId: string): Promise<boolean> {
    const checks = [
      this.supabase.from('publications').select('id').eq('status', 'published').neq('id', publicationId).eq('pdf_id', mediaId).limit(1),
      this.supabase.from('publications').select('id').eq('status', 'published').neq('id', publicationId).eq('cover_id', mediaId).limit(1),
      this.supabase.from('expertise_domains').select('id').eq('status', 'published').eq('image_id', mediaId).limit(1),
      this.supabase.from('founder_profile').select('id').eq('status', 'published').eq('portrait_id', mediaId).limit(1),
    ];
    for (const check of checks) {
      const { data, error } = await check;
      if (error) throw toHttpError(error);
      if (data && data.length > 0) return true;
    }
    return false;
  }

  /** Couverture : une image ; PDF : un PDF. Média absent ou d'un autre type : 409. */
  private async assertMedia(dto: { coverId?: string | null; pdfId?: string | null }): Promise<void> {
    if (dto.coverId) await this.media.assertKind(dto.coverId, 'image');
    if (dto.pdfId) await this.media.assertKind(dto.pdfId, 'pdf');
  }
}

function toColumns(dto: CreatePublicationDto | UpdatePublicationDto): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [field, column] of Object.entries(FIELD_COLUMNS)) {
    const value = dto[field as keyof typeof FIELD_COLUMNS];
    if (value === undefined) continue;
    values[column] = field === 'keywords' ? (value as string[]).map((k) => k.trim()) : value;
  }
  return values;
}

function toAdmin(row: AdminRow): AdminPublication {
  return {
    id: row.id,
    slug: row.slug,
    type: row.type,
    publicationDate: row.publication_date,
    authors: row.authors,
    keywords: row.keywords ?? [],
    doi: row.doi,
    license: row.license,
    coverId: row.cover_id,
    pdfId: row.pdf_id,
    status: row.status,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    translations: (row.publication_translations ?? []).map((t) => ({
      locale: t.locale,
      title: t.title,
      summary: t.summary,
      description: t.description,
      seoTitle: t.seo_title,
      seoDescription: t.seo_description,
      updatedAt: t.updated_at,
    })),
  };
}
