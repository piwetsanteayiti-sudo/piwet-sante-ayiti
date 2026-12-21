import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { SLUG_PATTERN } from '../../../common/dto/params.dto.js';
import { SERVICE_ICONS, type ServiceIcon } from '../services.config.js';

/**
 * POST /admin/services : nouveau service (Administrateur ; liste fermée,
 * matrice note 3), toujours créé en brouillon. Pas de statut ici : il a sa
 * route dédiée.
 */
export class CreateServiceDto {
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug!: string;

  @IsIn(SERVICE_ICONS)
  icon!: ServiceIcon;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PATCH /admin/services/:id : champs non traduits ; `null` refusé. */
export class UpdateServiceDto {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(SERVICE_ICONS)
  icon?: ServiceIcon;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PUT /admin/services/:id/translations/:locale. `null` efface un champ facultatif. */
export class ServiceTranslationDto {
  @IsString()
  @Length(1, 160)
  title!: string;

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
