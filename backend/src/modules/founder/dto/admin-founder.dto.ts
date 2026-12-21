import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/**
 * PATCH /admin/founder : nom et lien de profil. Le statut a sa route ; le
 * portrait arrive avec le module Média. `profileUrl: null` retire le lien.
 */
export class UpdateFounderDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 120)
  fullName?: string;

  /** https uniquement (CLAUDE.md règle 5). */
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsUrl({ protocols: ['https'], require_protocol: true, require_valid_protocol: true })
  @MaxLength(500)
  profileUrl?: string | null;
}

/** PUT /admin/founder/translations/:locale */
export class FounderTranslationDto {
  @IsString()
  @Length(1, 160)
  role!: string;

  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @Length(1, 300, { each: true })
  education!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(600)
  shortBio?: string | null;

  /** Texte riche : assaini par sanitize-html avant enregistrement. */
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  biography?: string | null;
}
