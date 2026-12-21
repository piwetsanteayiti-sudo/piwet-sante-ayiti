import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { SLUG_PATTERN } from '../../../common/dto/params.dto.js';
import { PAGE_TYPES, type PageType } from '../pages.service.js';

/** POST /admin/pages : création d'une page (toujours en brouillon). */
export class CreatePageDto {
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug!: string;

  @IsIn(PAGE_TYPES)
  pageType!: PageType;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/**
 * PATCH /admin/pages/:id : champs non traduits. `status` n'en fait pas
 * partie (route dédiée) : il est refusé (400) par forbidNonWhitelisted.
 * ValidateIf plutôt que IsOptional : `null` est refusé (champs obligatoires).
 */
export class UpdatePageDto {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(PAGE_TYPES)
  pageType?: PageType;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** PUT /admin/pages/:id/translations/:locale. `null` efface un champ facultatif. */
export class PageTranslationDto {
  @IsString()
  @Length(1, 200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  summary?: string | null;

  /** Texte riche : assaini par sanitize-html avant enregistrement. */
  @IsOptional()
  @IsString()
  @MaxLength(50000)
  body?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(70)
  seoTitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoDescription?: string | null;
}
