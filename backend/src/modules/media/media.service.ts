import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { PageMeta } from '../../common/editorial-store.js';
import { NOT_FOUND_MESSAGE, toHttpError } from '../../common/editorial.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import { cleanOriginalName, detectFileType, extensionOf, pdfHasActiveContent } from './file-signature.js';
import { MediaStorage } from './media-storage.service.js';
import {
  MEDIA_REFERENCES,
  MEDIA_RULES,
  UPLOAD_BUCKET,
  type MediaBucket,
  type MediaKind,
  type MediaReference,
  type MediaType,
} from './media.config.js';

/** Fichier reçu par multer (stockage en mémoire). */
export interface UploadedMediaFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface MediaRow {
  id: string;
  bucket: MediaBucket;
  path: string;
  original_name: string | null;
  mime_type: MediaType;
  size_bytes: number;
  alt_text: string | null;
  created_at: string;
  updated_at: string;
}

/** Vue d'administration d'un média : jamais le propriétaire ni le chemin brut. */
export interface AdminMedia {
  id: string;
  bucket: MediaBucket;
  mimeType: MediaType;
  sizeBytes: number;
  originalName: string | null;
  altText: string | null;
  /** URL publique si le fichier est publié, sinon null. */
  url: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Élément de la liste : nombre d'utilisations et miniature (image seulement). */
export interface AdminMediaListItem extends AdminMedia {
  usageCount: number;
  /** URL publique, ou URL signée de 5 minutes pour une image privée ; null pour un PDF privé. */
  previewUrl: string | null;
}

/** Contenu qui utilise un média (fiche d'administration). */
export interface MediaUsage {
  resource: MediaReference['resource'];
  field: MediaReference['field'];
  id: string;
  /** Slug du contenu (null pour le profil du fondateur). */
  ref: string | null;
  status: string;
}

/** Utilisations détaillées au plus par colonne de référence (fiche d'un média). */
const USAGE_LIMIT = 50;

/** Colonnes explicites (règle 2) ; owner_id n'est jamais renvoyé. */
const COLUMNS = 'id, bucket, path, original_name, mime_type, size_bytes, alt_text, created_at, updated_at';
const RESOURCE = 'media';

/**
 * Médias de l'administration (/admin/media) et déplacements de fichiers à la
 * publication. Règles : matrice-permissions.md (Médias, conditions 6 à 9),
 * threat-model M14 (upload malveillant), M15 (fichier non publié exposé).
 */
@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly storage: MediaStorage,
    private readonly audit: AuditService,
  ) {}

  /**
   * Dépôt : type MIME déclaré, extension et signature du fichier doivent
   * concorder (SVG et tout autre type refusés), taille par type, PDF sans
   * action active ; nom régénéré ; dépôt dans private-editorial.
   */
  async upload(admin: AdminContext, file: UploadedMediaFile | undefined, altText?: string): Promise<AdminMedia> {
    if (!file?.buffer?.length) throw new BadRequestException('Fichier requis');

    const detected = detectFileType(file.buffer);
    const rule = detected ? MEDIA_RULES[detected] : null;
    if (!detected || !rule || detected !== file.mimetype || !rule.extensions.includes(extensionOf(file.originalname))) {
      throw new UnsupportedMediaTypeException('Type de fichier refusé (WebP, JPEG, PNG ou PDF)');
    }
    if (file.buffer.length > rule.maxBytes) throw new PayloadTooLargeException('Fichier trop volumineux');
    if (detected === 'application/pdf' && pdfHasActiveContent(file.buffer)) {
      throw new BadRequestException('PDF refusé : il contient un script ou une action automatique');
    }

    const path = `${rule.folder}/${randomUUID()}.${rule.storedExtension}`;
    await this.storage.upload(UPLOAD_BUCKET, path, file.buffer, detected);

    const { data, error } = await this.supabase
      .from('media_assets')
      .insert({
        bucket: UPLOAD_BUCKET,
        path,
        original_name: cleanOriginalName(file.originalname),
        mime_type: detected,
        size_bytes: file.buffer.length,
        alt_text: altText?.trim() || null,
        owner_id: admin.profileId,
      })
      .select(COLUMNS)
      .single<MediaRow>();
    if (error) {
      // Pas de fichier sans fiche : le dépôt est annulé.
      await this.storage.remove(UPLOAD_BUCKET, path).catch(() => this.logger.error('Fichier déposé non retiré après échec'));
      throw toHttpError(error);
    }
    await this.audit.record(admin, `${RESOURCE}.create`, RESOURCE, data.id, {
      fields: altText ? ['file', 'altText'] : ['file'],
    });
    return this.toAdmin(data);
  }

  /**
   * Liste paginée, filtrable par catégorie, avec pour chaque média le nombre
   * de contenus qui l'utilisent et une miniature (images privées : URL
   * signées de 5 minutes, générées en un appel pour la page).
   */
  async list(page: number, limit: number, kind?: MediaKind): Promise<{ data: AdminMediaListItem[]; meta: PageMeta }> {
    const from = (page - 1) * limit;
    let query = this.supabase.from('media_assets').select(COLUMNS, { count: 'exact' });
    if (kind === 'pdf') query = query.eq('mime_type', 'application/pdf');
    if (kind === 'image') query = query.neq('mime_type', 'application/pdf');
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, from + limit - 1)
      .returns<MediaRow[]>();
    if (error) throw toHttpError(error);
    const rows = data ?? [];
    const usage = await this.usageCounts(rows.map((row) => row.id));
    const privateImages = rows.filter((row) => row.bucket === UPLOAD_BUCKET && row.mime_type !== 'application/pdf');
    const thumbnails = await this.storage.signedUrls(UPLOAD_BUCKET, privateImages.map((row) => row.path));
    const total = count ?? 0;
    return {
      data: rows.map((row) => {
        const media = this.toAdmin(row);
        return { ...media, usageCount: usage.get(row.id) ?? 0, previewUrl: media.url ?? thumbnails.get(row.path) ?? null };
      }),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Fiche d'un média, avec un aperçu (URL publique, ou URL signée de 5
   * minutes) et les contenus qui l'utilisent, quel que soit leur statut.
   */
  async get(id: string): Promise<AdminMedia & { previewUrl: string; usages: MediaUsage[] }> {
    const row = await this.findRow(id);
    const media = this.toAdmin(row);
    const usages = await this.usagesOf(id);
    return { ...media, previewUrl: media.url ?? (await this.storage.signedUrl(row.bucket, row.path)), usages };
  }

  async updateAltText(admin: AdminContext, id: string, altText: string | null): Promise<AdminMedia> {
    await this.findRow(id);
    const { data, error } = await this.supabase
      .from('media_assets')
      .update({ alt_text: altText?.trim() || null })
      .eq('id', id)
      .select(COLUMNS)
      .single<MediaRow>();
    if (error) throw toHttpError(error);
    await this.audit.record(admin, `${RESOURCE}.update`, RESOURCE, id, { fields: ['altText'] });
    return this.toAdmin(data);
  }

  /**
   * Suppression (Administrateur) d'un média relié à aucun contenu : la clé
   * étrangère RESTRICT refuse sinon (409, matrice note 9). Le fichier est
   * retiré du stockage ensuite ; un échec est journalisé (fichier orphelin
   * dans le bucket privé, sans fiche ni lien).
   */
  async remove(admin: AdminContext, id: string): Promise<void> {
    const row = await this.findRow(id);
    const { error } = await this.supabase.from('media_assets').delete().eq('id', id);
    if (error) throw toHttpError(error);
    await this.audit.record(admin, `${RESOURCE}.delete`, RESOURCE, id);
    await this.storage.remove(row.bucket, row.path).catch(() =>
      this.logger.error(`Fichier du média ${id} non retiré du stockage`),
    );
  }

  // ---------------------------------------------------------------------------
  // Utilisé par les contenus (publications, actualités)
  // ---------------------------------------------------------------------------

  /** Médias par identifiant (lecture interne, colonnes explicites). */
  async findByIds(ids: (string | null | undefined)[]): Promise<Map<string, MediaRow>> {
    const wanted = [...new Set(ids.filter((id): id is string => !!id))];
    if (wanted.length === 0) return new Map();
    const { data, error } = await this.supabase
      .from('media_assets')
      .select(COLUMNS)
      .in('id', wanted)
      .returns<MediaRow[]>();
    if (error) throw toHttpError(error);
    return new Map((data ?? []).map((row) => [row.id, row]));
  }

  /** Vérifie qu'un média existe et a le type attendu (PDF ou image). */
  async assertKind(id: string, kind: 'pdf' | 'image'): Promise<MediaRow> {
    const row = (await this.findByIds([id])).get(id);
    const ok = row && (kind === 'pdf' ? row.mime_type === 'application/pdf' : row.mime_type !== 'application/pdf');
    if (!ok) throw new ConflictException(kind === 'pdf' ? 'PDF introuvable' : 'Image introuvable');
    return row;
  }

  /** URL publique d'un média publié (null s'il est encore privé). */
  publicUrl(row: MediaRow | undefined): string | null {
    return row ? this.storage.publicUrl(row.bucket, row.path) : null;
  }

  /**
   * Publie des fichiers : chacun passe dans le bucket public de son type
   * (PDF → public-publications, image → public-site-media). Tout ou rien :
   * en cas d'échec, les fichiers déjà déplacés reviennent dans le bucket privé.
   * Renvoie les fichiers effectivement déplacés (pour une compensation).
   */
  async publish(admin: AdminContext, rows: MediaRow[]): Promise<MediaRow[]> {
    const moved: MediaRow[] = [];
    try {
      for (const row of rows) {
        const target = MEDIA_RULES[row.mime_type].publicBucket;
        if (row.bucket === target) continue;
        await this.moveTo(admin, row, target);
        moved.push(row);
      }
    } catch (error) {
      await this.unpublish(admin, moved).catch(() => this.logger.error('Retour des fichiers dans le bucket privé impossible'));
      throw error;
    }
    return moved;
  }

  /**
   * Le média sert-il à un contenu publié (programmé compris), hors le contenu
   * `except` ? Sert à ne pas ramener dans le bucket privé un fichier encore
   * affiché ailleurs (M15). Liste : MEDIA_REFERENCES.
   */
  async isUsedByPublished(mediaId: string, except: { table: 'publications' | 'news'; id: string }): Promise<boolean> {
    for (const { table, column } of MEDIA_REFERENCES) {
      let query = this.supabase.from(table).select('id').eq('status', 'published').eq(column, mediaId);
      if (table === except.table) query = query.neq('id', except.id);
      const { data, error } = await query.limit(1);
      if (error) throw toHttpError(error);
      if (data && data.length > 0) return true;
    }
    return false;
  }

  /** Ramène des fichiers dans le bucket privé (dépublication, archivage). */
  async unpublish(admin: AdminContext, rows: MediaRow[]): Promise<void> {
    for (const row of rows) {
      if (row.bucket !== UPLOAD_BUCKET) await this.moveTo(admin, row, UPLOAD_BUCKET);
    }
  }

  /** Déplace le fichier puis met à jour la fiche ; annule le déplacement si la fiche échoue. */
  private async moveTo(admin: AdminContext, row: MediaRow, target: MediaBucket): Promise<void> {
    const from = row.bucket;
    await this.storage.move(row.path, from, target);
    const { error } = await this.supabase.from('media_assets').update({ bucket: target }).eq('id', row.id);
    if (error) {
      await this.storage.move(row.path, target, from).catch(() => this.logger.error(`Fichier du média ${row.id} à replacer`));
      throw toHttpError(error);
    }
    row.bucket = target;
    await this.audit.record(admin, `${RESOURCE}.move`, RESOURCE, row.id, { from, to: target });
  }

  /** Nombre de contenus (tous statuts) qui utilisent chacun des médias. */
  private async usageCounts(ids: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (ids.length === 0) return counts;
    for (const { table, column } of MEDIA_REFERENCES) {
      const { data, error } = await this.supabase
        .from(table)
        .select(`id, ${column}`)
        .in(column, ids)
        .returns<Record<string, string | null>[]>();
      if (error) throw toHttpError(error);
      for (const item of data ?? []) {
        const mediaId = item[column];
        if (mediaId) counts.set(mediaId, (counts.get(mediaId) ?? 0) + 1);
      }
    }
    return counts;
  }

  /** Contenus (tous statuts) qui utilisent un média : colonnes explicites. */
  private async usagesOf(mediaId: string): Promise<MediaUsage[]> {
    const usages: MediaUsage[] = [];
    for (const reference of MEDIA_REFERENCES) {
      const columns = reference.ref ? `id, status, ${reference.ref}` : 'id, status';
      const { data, error } = await this.supabase
        .from(reference.table)
        .select(columns)
        .eq(reference.column, mediaId)
        .order('id', { ascending: true })
        .limit(USAGE_LIMIT)
        .returns<Record<string, string>[]>();
      if (error) throw toHttpError(error);
      for (const item of data ?? []) {
        usages.push({
          resource: reference.resource,
          field: reference.field,
          id: item.id,
          ref: reference.ref ? (item[reference.ref] ?? null) : null,
          status: item.status,
        });
      }
    }
    return usages;
  }

  private async findRow(id: string): Promise<MediaRow> {
    const row = (await this.findByIds([id])).get(id);
    if (!row) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return row;
  }

  private toAdmin(row: MediaRow): AdminMedia {
    return {
      id: row.id,
      bucket: row.bucket,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      originalName: row.original_name,
      altText: row.alt_text,
      url: this.storage.publicUrl(row.bucket, row.path),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
