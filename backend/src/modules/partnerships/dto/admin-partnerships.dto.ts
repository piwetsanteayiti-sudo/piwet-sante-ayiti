import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { SLUG_PATTERN } from '../../../common/dto/params.dto.js';
import {
  PARTNERSHIP_AXIS_ICONS,
  PARTNERSHIP_TYPE_ICONS,
  type PartnershipAxisIcon,
  type PartnershipTypeIcon,
} from '../partnerships.config.js';

/**
 * Champs non traduits communs. Un élément est toujours créé en brouillon :
 * ni statut ni identifiant ici (le statut a sa route dédiée).
 */
class SortOrderFields {
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** POST /admin/partnerships/types (Éditeur, Administrateur). */
export class CreatePartnershipTypeDto extends SortOrderFields {
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug!: string;

  @IsIn(PARTNERSHIP_TYPE_ICONS)
  icon!: PartnershipTypeIcon;
}

/** PATCH /admin/partnerships/types/:id ; `null` refusé. */
export class UpdatePartnershipTypeDto extends SortOrderFields {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(PARTNERSHIP_TYPE_ICONS)
  icon?: PartnershipTypeIcon;
}

/** POST /admin/partnerships/axes (Éditeur, Administrateur). */
export class CreatePartnershipAxisDto extends SortOrderFields {
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug!: string;

  @IsIn(PARTNERSHIP_AXIS_ICONS)
  icon!: PartnershipAxisIcon;
}

/** PATCH /admin/partnerships/axes/:id ; `null` refusé. */
export class UpdatePartnershipAxisDto extends SortOrderFields {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(PARTNERSHIP_AXIS_ICONS)
  icon?: PartnershipAxisIcon;
}

/** PUT /admin/partnerships/types/:id/translations/:locale. Texte brut ; `null` efface la description. */
export class PartnershipTypeTranslationDto {
  @IsString()
  @Length(1, 120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string | null;
}

/** PUT /admin/partnerships/axes/:id/translations/:locale. Texte brut ; `null` efface la description. */
export class PartnershipAxisTranslationDto {
  @IsString()
  @Length(1, 160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string | null;
}
