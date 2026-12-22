import { Type } from 'class-transformer';
import { IsDefined, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { MEDIA_KINDS, type MediaKind } from '../media.config.js';

/** Champs texte du formulaire POST /admin/media (multipart), en plus du fichier. */
export class UploadMediaDto {
  @IsOptional()
  @IsString()
  @MaxLength(250)
  altText?: string;
}

/** PATCH /admin/media/:id : seul le texte alternatif se modifie ; `null` l'efface. */
export class UpdateMediaDto {
  @IsDefined()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(250)
  altText!: string | null;
}

/**
 * GET /admin/media : liste paginée, limit plafonné à 50 (CLAUDE.md règle 1),
 * filtrable par catégorie (image ou PDF) pour les sélecteurs des éditeurs.
 */
export class MediaListQueryDto {
  @IsOptional()
  @IsIn(MEDIA_KINDS)
  kind?: MediaKind;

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
}
