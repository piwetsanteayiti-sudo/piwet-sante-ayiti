/**
 * Médias (cahier § 15.4, politique-securite.md § 5.2, threat-model M14, M15).
 * Types autorisés : WebP, JPEG, PNG, PDF. SVG refusés (XSS stocké, M07).
 * Tailles retenues le 20/12/2026 : images 5 Mo, PDF 20 Mo (mêmes valeurs que
 * les contraintes de media_assets et les limites des buckets, 0006).
 */
export const MEDIA_BUCKETS = ['private-editorial', 'public-site-media', 'public-publications'] as const;
export type MediaBucket = (typeof MEDIA_BUCKETS)[number];

/** Bucket de dépôt : tout fichier arrive privé (matrice, note 7). */
export const UPLOAD_BUCKET: MediaBucket = 'private-editorial';

export const MEDIA_TYPES = ['image/webp', 'image/jpeg', 'image/png', 'application/pdf'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export interface MediaTypeRule {
  /** Extensions acceptées pour le nom d'origine (en minuscules). */
  extensions: string[];
  /** Extension du chemin généré (CHECK media_assets_extension_type). */
  storedExtension: string;
  maxBytes: number;
  /** Dossier du chemin généré dans le bucket. */
  folder: string;
  /** Bucket public au moment de la publication. */
  publicBucket: MediaBucket;
}

const MB = 1024 * 1024;

export const MEDIA_RULES: Record<MediaType, MediaTypeRule> = {
  'image/webp': { extensions: ['webp'], storedExtension: 'webp', maxBytes: 5 * MB, folder: 'images', publicBucket: 'public-site-media' },
  'image/jpeg': { extensions: ['jpg', 'jpeg'], storedExtension: 'jpg', maxBytes: 5 * MB, folder: 'images', publicBucket: 'public-site-media' },
  'image/png': { extensions: ['png'], storedExtension: 'png', maxBytes: 5 * MB, folder: 'images', publicBucket: 'public-site-media' },
  'application/pdf': { extensions: ['pdf'], storedExtension: 'pdf', maxBytes: 20 * MB, folder: 'documents', publicBucket: 'public-publications' },
};

/** Taille maximale toutes catégories confondues (limite de multer). */
export const MAX_UPLOAD_BYTES = 20 * MB;

/** Durée des URL signées d'aperçu des fichiers privés (02_policies_objets.sql). */
export const SIGNED_URL_SECONDS = 300;
