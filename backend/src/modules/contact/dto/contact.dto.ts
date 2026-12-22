import { Transform, Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { LOCALES, type Locale } from '../../../common/locale.js';
import {
  CONTACT_LIMITS,
  CONTACT_STATUSES,
  CONTACT_SUBJECTS,
  type ContactStatus,
  type ContactSubject,
} from '../contact.config.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Une ligne, sans caractère de contrôle (voulu : on refuse ces caractères). */
// oxlint-disable-next-line no-control-regex
const SINGLE_LINE = /^[^\u0000-\u001f\u007f]*$/;
/** Plusieurs lignes : retours à la ligne et tabulations permis, autres caractères de contrôle refusés. */
// oxlint-disable-next-line no-control-regex
const MULTI_LINE = /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/;

/**
 * POST /contact (cahier § 9.3). Aucun champ médical (§ 17.4, M22) ; aucun
 * statut, identifiant ni champ interne accepté (forbidNonWhitelisted).
 * Les textes sont rognés avant validation.
 */
export class CreateContactMessageDto {
  @Transform(trim)
  @IsString()
  @Length(...CONTACT_LIMITS.fullName)
  @Matches(SINGLE_LINE)
  fullName!: string;

  @Transform(trim)
  @IsString()
  @MaxLength(CONTACT_LIMITS.email)
  @IsEmail({ allow_display_name: false, allow_ip_domain: false, require_tld: true })
  email!: string;

  @Transform(trim)
  @IsString()
  @Length(...CONTACT_LIMITS.organization)
  @Matches(SINGLE_LINE)
  organization!: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(CONTACT_SUBJECTS)
  subject?: ContactSubject;

  @Transform(trim)
  @IsString()
  @Length(...CONTACT_LIMITS.message)
  @Matches(MULTI_LINE)
  message!: string;

  /** Langue de l'interface au moment de l'envoi. */
  @IsIn(LOCALES)
  locale!: Locale;

  /**
   * Champ piège (honeypot), caché aux personnes : un robot qui le remplit
   * reçoit la même réponse, mais rien n'est enregistré (M10).
   */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}

/** GET /admin/contact-messages : liste paginée (limit ≤ 50), filtrable par état. */
export class ContactMessagesQueryDto {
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
  @IsIn(CONTACT_STATUSES)
  status?: ContactStatus;
}

/**
 * PATCH /admin/contact-messages/:id (matrice note 12) : seulement l'état et
 * les notes internes. `handled_by` et `handled_at` sont fixés par l'API ; le
 * contenu envoyé par le visiteur n'est jamais modifiable.
 */
export class UpdateContactMessageDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(CONTACT_STATUSES)
  status?: ContactStatus;

  /** `null` efface les notes. */
  @IsOptional()
  @IsString()
  @MaxLength(CONTACT_LIMITS.internalNotes)
  @Matches(MULTI_LINE)
  internalNotes?: string | null;
}
