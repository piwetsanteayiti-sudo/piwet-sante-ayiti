import { Transform, Type } from 'class-transformer';
import { Equals, IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { LOCALES, type Locale } from '../../../common/locale.js';
import { TOKEN_PATTERN } from '../newsletter.config.js';

const normalizeEmail = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

/**
 * POST /newsletter/subscriptions (cahier § 9, M8) : e-mail, langue de
 * l'interface, consentement explicite (case cochée : `true` exigé) et champ
 * piège. Aucun autre champ accepté (forbidNonWhitelisted) : ni statut, ni
 * date, ni jeton.
 */
export class SubscribeDto {
  @Transform(normalizeEmail)
  @IsString()
  @MaxLength(254)
  @IsEmail({ allow_display_name: false, allow_ip_domain: false, require_tld: true })
  email!: string;

  @IsIn(LOCALES)
  locale!: Locale;

  /** Consentement explicite au texte en vigueur (CONSENT_VERSION). */
  @Equals(true)
  consent!: true;

  /**
   * Champ piège (honeypot), caché aux personnes : rempli, la réponse est la
   * même, mais rien n'est enregistré ni envoyé (M10).
   */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}

/**
 * POST /newsletter/confirmations et /newsletter/unsubscriptions : le jeton
 * reçu par e-mail (base64url, 43 caractères), dans le corps, jamais dans
 * l'URL.
 */
export class NewsletterTokenDto {
  @IsString()
  @Matches(TOKEN_PATTERN)
  token!: string;
}

/** Statuts d'un abonné (CHECK de 0013). */
export const SUBSCRIBER_STATUSES = ['pending', 'confirmed', 'unsubscribed'] as const;
export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];

/**
 * GET /admin/newsletter : liste paginée (limit ≤ 50), filtrable par statut,
 * recherche dans l'adresse (paramètre lié .ilike, caractères spéciaux
 * échappés : jamais interpolée dans .or() ni .filter()).
 */
export class NewsletterAdminQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @IsIn(SUBSCRIBER_STATUSES)
  status?: SubscriberStatus;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;
}
