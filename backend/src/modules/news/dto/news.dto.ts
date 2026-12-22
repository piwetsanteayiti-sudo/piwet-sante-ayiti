import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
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
import { CONTENT_STATUSES, type ContentStatus } from '../../../common/editorial.js';
import { LOCALES, type Locale } from '../../../common/locale.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** GET /news (cahier § 16.1) : langue et pagination, tous facultatifs (limit ≤ 50). */
export class NewsQueryDto {
  @IsOptional()
  @IsIn(LOCALES)
  locale?: Locale;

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
 * POST /admin/news : nouvelle actualité, toujours en brouillon. Ni statut ni
 * date de parution ici (règle 1) : la route de statut s'en charge.
 */
export class CreateNewsDto {
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug!: string;

  @IsOptional()
  @IsUUID()
  coverId?: string | null;
}

/** PATCH /admin/news/:id : champs non traduits ; `null` retire la couverture. */
export class UpdateNewsDto {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(SLUG_PATTERN)
  @MaxLength(80)
  slug?: string;

  @IsOptional()
  @IsUUID()
  coverId?: string | null;
}

/** PUT /admin/news/:id/translations/:locale. `null` efface un champ facultatif. */
export class NewsTranslationDto {
  @Transform(trim)
  @IsString()
  @Length(1, 250)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  summary?: string | null;

  /** Texte riche : assaini par sanitize-html avant enregistrement. */
  @IsOptional()
  @IsString()
  @MaxLength(20000)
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

/**
 * PATCH /admin/news/:id/status. `publishedAt` (date ISO 8601 avec fuseau)
 * fixe la date de parution, future pour programmer ; accepté seulement avec
 * `status: 'published'`, donc réservé à l'Administrateur (matrice, note 4).
 */
export class NewsStatusDto {
  @IsIn(CONTENT_STATUSES)
  status!: ContentStatus;

  @ValidateIf((_, value) => value !== undefined)
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/(Z|[+-]\d{2}:\d{2})$/, { message: 'publishedAt doit préciser le fuseau horaire' })
  publishedAt?: string;
}
