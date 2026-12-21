import { IsIn, IsOptional } from 'class-validator';
import { LOCALES, type Locale } from '../../../common/locale.js';

/**
 * Paramètre de requête ?locale= (cahier § 16.1). Absent : langue par défaut.
 * Tout autre paramètre est refusé (400) par le ValidationPipe global.
 */
export class LocaleQueryDto {
  @IsOptional()
  @IsIn(LOCALES)
  locale?: Locale;
}
