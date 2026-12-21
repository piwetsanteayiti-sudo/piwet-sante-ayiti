import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { SLUG_PATTERN } from '../../../common/dto/params.dto.js';
import { EXPERTISE_ICONS, type ExpertiseIcon } from '../expertise.config.js';

/**
 * POST /admin/expertise : nouveau domaine (Administrateur ; liste fermée,
 * matrice note 3), toujours créé en brouillon. Ni statut ni image ici :
 * le statut a sa route, l'image arrive avec le module Média.
 */
export class CreateExpertiseDto {
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug!: string;

  @IsIn(EXPERTISE_ICONS)
  icon!: ExpertiseIcon;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PATCH /admin/expertise/:id : champs non traduits ; `null` refusé. */
export class UpdateExpertiseDto {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(EXPERTISE_ICONS)
  icon?: ExpertiseIcon;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PUT /admin/expertise/:id/translations/:locale. `null` efface un champ facultatif. */
export class ExpertiseTranslationDto {
  @IsString()
  @Length(1, 120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  shortDescription?: string | null;

  /** Fiche détaillée en texte riche : assainie par sanitize-html avant enregistrement. */
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(70)
  seoTitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoDescription?: string | null;
}
