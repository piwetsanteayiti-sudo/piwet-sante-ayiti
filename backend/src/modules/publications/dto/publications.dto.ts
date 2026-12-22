import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { SLUG_PATTERN } from '../../../common/dto/params.dto.js';
import { LOCALES, type Locale } from '../../../common/locale.js';
import { PUBLICATION_TYPES, type PublicationType } from '../publications.config.js';

/** Format DOI (même expression que la contrainte de 0006). */
export const DOI_PATTERN = /^10\.[0-9]{4,9}\/\S+$/;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/**
 * GET /publications (cahier § 16.1) : filtres du catalogue, tous facultatifs.
 * La recherche libre porte sur le titre, les auteurs et les mots-clés ; elle
 * passe à une fonction SQL paramétrée (aucune concaténation, règle 6).
 */
export class PublicationsQueryDto {
  @IsOptional()
  @IsIn(LOCALES)
  locale?: Locale;

  @IsOptional()
  @IsIn(PUBLICATION_TYPES)
  category?: PublicationType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

/**
 * POST /admin/publications : nouvelle publication, toujours en brouillon.
 * Ni statut ni propriétaire ici (règle 1) : le statut a sa route.
 */
export class CreatePublicationDto {
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug!: string;

  @IsIn(PUBLICATION_TYPES)
  type!: PublicationType;

  /** Date de parution (AAAA-MM-JJ). */
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  publicationDate!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 300)
  authors!: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Length(1, 60, { each: true })
  keywords?: string[];

  @IsOptional()
  @Matches(DOI_PATTERN)
  @MaxLength(200)
  doi?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  license?: string | null;

  @IsOptional()
  @IsUUID()
  coverId?: string | null;

  @IsOptional()
  @IsUUID()
  pdfId?: string | null;
}

/** PATCH /admin/publications/:id : champs non traduits ; `null` efface un champ facultatif. */
export class UpdatePublicationDto {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(PUBLICATION_TYPES)
  type?: PublicationType;

  @ValidateIf((_, value) => value !== undefined)
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  publicationDate?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 300)
  authors?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Length(1, 60, { each: true })
  keywords?: string[];

  @IsOptional()
  @Matches(DOI_PATTERN)
  @MaxLength(200)
  doi?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  license?: string | null;

  @IsOptional()
  @IsUUID()
  coverId?: string | null;

  @IsOptional()
  @IsUUID()
  pdfId?: string | null;
}

/** PUT /admin/publications/:id/translations/:locale. `null` efface un champ facultatif. */
export class PublicationTranslationDto {
  @Transform(trim)
  @IsString()
  @Length(1, 250)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  summary?: string | null;

  /** Texte riche : assaini par sanitize-html avant enregistrement. */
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
