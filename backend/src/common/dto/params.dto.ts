import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { CONTENT_STATUSES, type ContentStatus } from '../editorial.js';
import { LOCALES, type Locale } from '../locale.js';

/** Format des slugs et codes (CHECK des migrations). */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Colonnes de tri proposées aux listes d'administration. */
export const ADMIN_SORT_COLUMNS = [
  'updated_at',
  'created_at',
  'published_at',
  'sort_order',
  'slug',
  'publication_date',
] as const;
export type AdminSortColumn = (typeof ADMIN_SORT_COLUMNS)[number];

/** Paramètre de chemin :id (UUID). */
export class IdParamDto {
  @IsUUID()
  id!: string;
}

/** Paramètre de chemin :slug. */
export class SlugParamDto {
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug!: string;
}

/** Paramètres de chemin :id et :locale (routes de traduction). */
export class TranslationParamsDto extends IdParamDto {
  @IsIn(LOCALES)
  locale!: Locale;
}

/** Paramètre de chemin :locale seul (contenu unique, ex. fondateur). */
export class LocaleParamDto {
  @IsIn(LOCALES)
  locale!: Locale;
}

/** Corps des routes de changement de statut (route séparée, matrice). */
export class StatusDto {
  @IsIn(CONTENT_STATUSES)
  status!: ContentStatus;
}

/** Liste paginée d'administration : limit plafonné à 50 (CLAUDE.md règle 1). */
export class AdminListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @IsIn(CONTENT_STATUSES)
  status?: ContentStatus;

  /**
   * Recherche dans l'identifiant du contenu (slug, code ou route), sans
   * distinction de casse. Passée en paramètre lié (.ilike), caractères
   * spéciaux échappés : jamais interpolée dans .or() ni .filter().
   */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  /** Colonne de tri ; refusée (400) si le contenu ne l'a pas. */
  @IsOptional()
  @IsIn(ADMIN_SORT_COLUMNS)
  sort?: AdminSortColumn;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}
