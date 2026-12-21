import { Type } from 'class-transformer';
import { IsDefined, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';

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

/** GET /admin/media : liste paginée, limit plafonné à 50 (CLAUDE.md règle 1). */
export class MediaListQueryDto {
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
