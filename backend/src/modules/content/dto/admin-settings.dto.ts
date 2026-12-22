import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { LOCALES, type Locale } from '../../../common/locale.js';

/** Réseaux prévus (CHECK de social_links.network). */
export const SOCIAL_NETWORKS = ['facebook', 'instagram', 'x', 'tiktok', 'linkedin'] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

/** Téléphone affiché tel que saisi : chiffres, espaces, +, parenthèses, points, tirets. */
export const PHONE_PATTERN = /^\+?[0-9 ().-]{6,30}$/;

/**
 * PATCH /admin/settings : paramètres publics du site (Administrateur).
 * Champs obligatoires en base : `null` refusé (ValidateIf, pas IsOptional).
 */
export class UpdateSettingsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 120)
  @Matches(/\S/)
  siteName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(LOCALES)
  defaultLocale?: Locale;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @ValidateIf((_, value) => value !== undefined)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @Matches(PHONE_PATTERN, { each: true })
  phones?: string[];
}

/** Paramètre de chemin :network. */
export class SocialNetworkParamDto {
  @IsIn(SOCIAL_NETWORKS)
  network!: SocialNetwork;
}

/**
 * PATCH /admin/settings/social-links/:network. URL en https uniquement
 * (CLAUDE.md règle 5) ; `url: null` retire le lien (il devient invisible).
 */
export class UpdateSocialLinkDto {
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(500)
  @Matches(/^https:\/\/[^\s/?#]+\.[^\s]+$/)
  url?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(100)
  sortOrder?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  visible?: boolean;
}
