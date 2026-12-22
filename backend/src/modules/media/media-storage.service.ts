import { Inject, Injectable, Logger } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { SIGNED_URL_SECONDS, type MediaBucket } from './media.config.js';

/**
 * Accès à Supabase Storage avec la clé service_role (seul l'API écrit,
 * 02_policies_objets.sql). Les erreurs du stockage ne sont jamais renvoyées
 * telles quelles : elles sont journalisées sans détail et remplacées par une
 * erreur générique (500, CLAUDE.md règle 4).
 */
@Injectable()
export class MediaStorage {
  private readonly logger = new Logger(MediaStorage.name);

  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async upload(bucket: MediaBucket, path: string, body: Buffer, contentType: string): Promise<void> {
    const { error } = await this.supabase.storage
      .from(bucket)
      .upload(path, body, { contentType, upsert: false, cacheControl: '3600' });
    if (error) this.fail('upload');
  }

  /** Déplace un fichier d'un bucket à l'autre (même chemin). */
  async move(path: string, from: MediaBucket, to: MediaBucket): Promise<void> {
    if (from === to) return;
    const { error } = await this.supabase.storage.from(from).move(path, path, { destinationBucket: to });
    if (error) this.fail('move');
  }

  async remove(bucket: MediaBucket, path: string): Promise<void> {
    const { error } = await this.supabase.storage.from(bucket).remove([path]);
    if (error) this.fail('remove');
  }

  /** URL publique (buckets publics seulement), null pour le bucket privé. */
  publicUrl(bucket: MediaBucket, path: string): string | null {
    if (bucket === 'private-editorial') return null;
    return this.supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  /** Aperçu d'un fichier privé : URL signée de courte durée. */
  async signedUrl(bucket: MediaBucket, path: string): Promise<string> {
    const { data, error } = await this.supabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_SECONDS);
    if (error || !data) this.fail('signedUrl');
    return data!.signedUrl;
  }

  /**
   * Miniatures de fichiers privés : URL signées de courte durée, en un seul
   * appel. Un échec ne bloque pas la liste : chemin → URL, vide si échec.
   */
  async signedUrls(bucket: MediaBucket, paths: string[]): Promise<Map<string, string>> {
    if (paths.length === 0) return new Map();
    const { data, error } = await this.supabase.storage.from(bucket).createSignedUrls(paths, SIGNED_URL_SECONDS);
    if (error || !data) {
      this.logger.error('Opération de stockage impossible (signedUrls)');
      return new Map();
    }
    const urls = new Map<string, string>();
    for (const item of data) {
      if (!item.error && item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
    }
    return urls;
  }

  private fail(operation: string): never {
    this.logger.error(`Opération de stockage impossible (${operation})`);
    throw new Error('Opération de stockage impossible');
  }
}
