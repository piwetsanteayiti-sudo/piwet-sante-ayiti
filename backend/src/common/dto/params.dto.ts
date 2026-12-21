import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { CONTENT_STATUSES, type ContentStatus } from '../editorial.js';
import { LOCALES, type Locale } from '../locale.js';

/** Format des slugs et codes (CHECK des migrations). */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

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
}
