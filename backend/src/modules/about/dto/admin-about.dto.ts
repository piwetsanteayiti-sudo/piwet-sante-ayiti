import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { SLUG_PATTERN } from '../../../common/dto/params.dto.js';

/** Icônes connues du frontend (CHECK de institution_values.icon). */
export const VALUE_ICONS = [
  'equity',
  'community',
  'transparency',
  'ethics',
  'innovation',
  'quality',
  'rights',
] as const;
export type ValueIcon = (typeof VALUE_ICONS)[number];

const defined = (_: object, value: unknown) => value !== undefined;

/** POST /admin/about/values (Administrateur) : valeur créée en brouillon. */
export class CreateValueDto {
  @Matches(SLUG_PATTERN)
  @MaxLength(60)
  code!: string;

  @IsIn(VALUE_ICONS)
  icon!: ValueIcon;

  @ValidateIf(defined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PATCH /admin/about/values/:id : champs non traduits (ni statut ni code). */
export class UpdateValueDto {
  @ValidateIf(defined)
  @IsIn(VALUE_ICONS)
  icon?: ValueIcon;

  @ValidateIf(defined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PUT /admin/about/values/:id/translations/:locale */
export class ValueTranslationDto {
  @IsString()
  @Length(1, 80)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;
}

/** POST /admin/about/governance (Administrateur) : organe créé en brouillon. */
export class CreateGovernanceBodyDto {
  @Matches(SLUG_PATTERN)
  @MaxLength(60)
  code!: string;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ValidateIf(defined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PATCH /admin/about/governance/:id : `parentId: null` rattache à la racine. */
export class UpdateGovernanceBodyDto {
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsUUID()
  parentId?: string | null;

  @ValidateIf(defined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PUT /admin/about/governance/:id/translations/:locale */
export class GovernanceTranslationDto {
  @IsString()
  @Length(1, 120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  role?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;
}
