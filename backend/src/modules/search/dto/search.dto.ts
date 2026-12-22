import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { LOCALES, type Locale } from '../../../common/locale.js';
import { MAX_SEARCH_PAGE_SIZE, SEARCH_Q_MAX, SEARCH_Q_MIN, SEARCH_TYPES, type SearchType } from '../search.config.js';

/** Blancs successifs ramenés à une espace, puis bords retirés. */
const squash = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value;

/** Caractères de contrôle refusés (NUL, échappements…) une fois les blancs normalisés. */
const NO_CONTROL_CHARS = /^[^\p{Cc}]*$/u;

/**
 * GET /search (cahier § 16.1) : `q` obligatoire (2 à 100 caractères après
 * normalisation des blancs), langue, type et pagination facultatifs
 * (limit ≤ 20). Tout autre paramètre est refusé (400) par le ValidationPipe
 * global. `q` part comme paramètre typé de search_site : aucune concaténation
 * SQL (règle 6, M06).
 */
export class SearchQueryDto {
  @Transform(squash)
  @IsString()
  @Length(SEARCH_Q_MIN, SEARCH_Q_MAX)
  @Matches(NO_CONTROL_CHARS)
  q!: string;

  @IsOptional()
  @IsIn(LOCALES)
  locale?: Locale;

  @IsOptional()
  @IsIn(SEARCH_TYPES)
  type?: SearchType;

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
  @Max(MAX_SEARCH_PAGE_SIZE)
  limit?: number;
}
