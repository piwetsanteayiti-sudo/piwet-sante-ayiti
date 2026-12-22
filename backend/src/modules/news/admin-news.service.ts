import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { EditorialStore, type EditorialRow, type PageMeta } from '../../common/editorial-store.js';
import { REFERENCE_LOCALE, toHttpError, type ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { sanitizeRichText } from '../../common/sanitize.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import { MediaService, type MediaRow } from '../media/media.service.js';
import type { CreateNewsDto, NewsTranslationDto, UpdateNewsDto } from './dto/news.dto.js';
import { NEWS_STORE, PUBLISHED_AT_MAX_DAYS_AHEAD, PUBLISHED_AT_MIN } from './news.config.js';

interface AdminTranslationRow {
  locale: Locale;
  title: string;
  summary: string | null;
  body: string | null;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
}

interface AdminRow extends EditorialRow {
  slug: string;
  cover_id: string | null;
  created_at: string;
  updated_at: string;
  news_translations?: AdminTranslationRow[];
}

export interface AdminNews {
  id: string;
  slug: string;
  coverId: string | null;
  status: ContentStatus;
  publishedAt: string | null;
  /** Publiée avec une date future : invisible du public jusqu'à cette date. */
  scheduled: boolean;
  createdAt: string;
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

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Administration des actualités (/admin/news). Règles : matrice
 * « Actualités » et note 4 — publier, programmer et dépublier sont réservés à
 * l'Administrateur (menace M21) ; l'Éditeur crée, modifie et archive ; le
 * Traducteur traduit (hors texte français). La publication rend publique la
 * couverture, la dépublication et l'archivage la ramènent dans le bucket
 * privé si aucun autre contenu publié ne l'utilise (M15).
 */
@Injectable()
export class AdminNewsService {
  private readonly logger = new Logger(AdminNewsService.name);
  private readonly store: EditorialStore<AdminRow>;

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly audit: AuditService,
    private readonly media: MediaService,
  ) {
    this.store = new EditorialStore<AdminRow>(supabase, audit, NEWS_STORE);
  }

  async list(page: number, limit: number, status?: ContentStatus): Promise<{ data: AdminNews[]; meta: PageMeta }> {
    const { data, meta } = await this.store.findPage(page, limit, status);
    return { data: data.map(toAdmin), meta };
  }

  async get(id: string): Promise<AdminNews> {
    return toAdmin(await this.store.findById(id));
  }

  async create(admin: AdminContext, dto: CreateNewsDto): Promise<AdminNews> {
    if (dto.coverId) await this.media.assertKind(dto.coverId, 'image');
    return toAdmin(await this.store.create(admin, toColumns(dto)));
  }

  async update(admin: AdminContext, id: string, dto: UpdateNewsDto): Promise<AdminNews> {
    const row = await this.store.findById(id);
    // La couverture d'une actualité en ligne (ou programmée) ne change pas sans
    // dépublier : la nouvelle serait privée, l'ancienne resterait publique.
    if (dto.coverId !== undefined && dto.coverId !== row.cover_id && row.status === 'published') {
      throw new ConflictException('Dépubliez l’actualité avant de changer sa couverture');
    }
    if (dto.coverId) await this.media.assertKind(dto.coverId, 'image');
    return toAdmin(await this.store.update(admin, id, toColumns(dto)));
  }

  async translate(admin: AdminContext, id: string, locale: Locale, dto: NewsTranslationDto): Promise<AdminNews> {
    const values: Record<string, unknown> = { title: dto.title };
    if (dto.summary !== undefined) values.summary = dto.summary?.trim() || null;
    if (dto.body !== undefined) values.body = sanitizeRichText(dto.body);
    if (dto.seoTitle !== undefined) values.seo_title = dto.seoTitle?.trim() || null;
    if (dto.seoDescription !== undefined) values.seo_description = dto.seoDescription?.trim() || null;
    return toAdmin(await this.store.upsertTranslation(admin, id, locale, values));
  }

  /**
   * Publier, programmer (date future), changer la date, dépublier :
   * Administrateur. Archiver, passer en brouillon ou en révision une
   * actualité non publiée : Éditeur et Administrateur.
   */
  async setStatus(admin: AdminContext, id: string, status: ContentStatus, publishedAt?: string): Promise<AdminNews> {
    if (publishedAt !== undefined && status !== 'published') {
      throw new BadRequestException('La date de parution ne s’utilise qu’avec la publication');
    }
    const date = publishedAt === undefined ? undefined : normalizeDate(publishedAt);
    const row = await this.store.findById(id);
    const touchesPublished = status === 'published' || (row.status === 'published' && status !== 'archived');
    if (touchesPublished && admin.role !== 'admin') throw new ForbiddenException('Accès refusé');

    if (row.status === status) {
      if (status === 'published' && date && date !== normalizeDate(row.published_at!)) {
        return toAdmin(await this.reschedule(admin, row, date));
      }
      return toAdmin(row);
    }
    if (status === 'published') return toAdmin(await this.publish(admin, row, date));

    const updated = await this.store.setStatus(admin, id, status);
    if (row.status === 'published') await this.releaseCover(admin, row);
    return toAdmin(updated);
  }

  /** Suppression : Administrateur, actualité jamais publiée (sinon 409 : archiver). */
  async remove(admin: AdminContext, id: string): Promise<void> {
    await this.store.remove(admin, id);
  }

  /**
   * Publication : texte français présent, couverture déplacée vers le bucket
   * public, puis statut et date. Si le statut échoue, la couverture déplacée
   * revient dans le bucket privé.
   */
  private async publish(admin: AdminContext, row: AdminRow, publishedAt?: string): Promise<AdminRow> {
    if (!row.news_translations?.some((t) => t.locale === REFERENCE_LOCALE)) {
      throw new ConflictException('La traduction française est requise avant publication');
    }
    const files: MediaRow[] = row.cover_id ? [await this.media.assertKind(row.cover_id, 'image')] : [];
    const moved = await this.media.publish(admin, files);
    try {
      return await this.store.setStatus(admin, row.id, 'published', undefined, { publishedAt });
    } catch (error) {
      await this.media.unpublish(admin, moved).catch(() => this.logger.error(`Couverture de l’actualité ${row.id} à replacer`));
      throw error;
    }
  }

  /** Nouvelle date de parution d'une actualité déjà publiée (ou programmée). */
  private async reschedule(admin: AdminContext, row: AdminRow, publishedAt: string): Promise<AdminRow> {
    const { error } = await this.supabase.from('news').update({ published_at: publishedAt }).eq('id', row.id);
    if (error) throw toHttpError(error);
    await this.audit.record(admin, 'news.reschedule', 'news', row.id, { from: row.published_at ?? undefined, to: publishedAt });
    return this.store.findById(row.id);
  }

  /**
   * Après dépublication ou archivage : la couverture revient dans le bucket
   * privé, sauf si un autre contenu publié l'utilise. Un échec est journalisé
   * et renvoie une erreur 500 (la vérification 12 de 99_verifications.sql
   * signale la couverture restée publique).
   */
  private async releaseCover(admin: AdminContext, row: AdminRow): Promise<void> {
    if (!row.cover_id) return;
    const cover = (await this.media.findByIds([row.cover_id])).get(row.cover_id);
    if (!cover || (await this.media.isUsedByPublished(cover.id, { table: 'news', id: row.id }))) return;
    try {
      await this.media.unpublish(admin, [cover]);
    } catch (error) {
      this.logger.error(`Couverture de l’actualité ${row.id} restée publique`);
      throw error;
    }
  }
}

/** Date ISO normalisée (UTC) et bornée : 2000 au plus tôt, un an à l'avance au plus. */
function normalizeDate(value: string): string {
  const time = Date.parse(value);
  if (Number.isNaN(time) || time < Date.parse(PUBLISHED_AT_MIN) || time > Date.now() + PUBLISHED_AT_MAX_DAYS_AHEAD * DAY_MS) {
    throw new BadRequestException('Date de parution hors limites');
  }
  return new Date(time).toISOString();
}

function toColumns(dto: CreateNewsDto | UpdateNewsDto): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  if (dto.slug !== undefined) values.slug = dto.slug;
  if (dto.coverId !== undefined) values.cover_id = dto.coverId;
  return values;
}

function toAdmin(row: AdminRow): AdminNews {
  return {
    id: row.id,
    slug: row.slug,
    coverId: row.cover_id,
    status: row.status,
    publishedAt: row.published_at,
    scheduled: row.status === 'published' && !!row.published_at && Date.parse(row.published_at) > Date.now(),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    translations: (row.news_translations ?? []).map((t) => ({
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
