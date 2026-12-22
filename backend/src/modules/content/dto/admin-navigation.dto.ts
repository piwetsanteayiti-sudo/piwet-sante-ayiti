import { IsBoolean, IsInt, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';

/** Chemin sans préfixe de langue (CHECK de navigation_items.route). */
export const NAVIGATION_ROUTE_PATTERN = /^\/[a-z0-9/-]*$/;

/**
 * POST /admin/navigation : nouvelle entrée (toujours en brouillon).
 * `route: null` = menu de regroupement ; `parentId: null` = premier niveau.
 * Ni `status` ni `id` : refusés (400) par forbidNonWhitelisted.
 */
export class CreateNavigationDto {
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsUUID()
  parentId?: string | null;

  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(120)
  @Matches(NAVIGATION_ROUTE_PATTERN)
  route?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  visible?: boolean;
}

/** PATCH /admin/navigation/:id : mêmes champs, tous facultatifs. */
export class UpdateNavigationDto extends CreateNavigationDto {}

/** PUT /admin/navigation/:id/translations/:locale : libellé du menu. */
export class NavigationTranslationDto {
  @IsString()
  @Length(1, 80)
  @Matches(/\S/)
  label!: string;
}
