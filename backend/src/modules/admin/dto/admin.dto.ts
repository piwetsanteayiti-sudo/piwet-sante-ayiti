import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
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
import { ADMIN_ROLES, type AdminRole } from '../../../auth/roles.js';
import { ADMIN_CONTENT_RESOURCES, type AdminContentResource } from '../admin.constants.js';

/** Pagination commune : limit plafonné à 50 (CLAUDE.md règle 1). */
class PageQueryDto {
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
}

/** GET /admin/translations : contenus auxquels il manque au moins une langue. */
export class TranslationGapsQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(ADMIN_CONTENT_RESOURCES)
  resource?: AdminContentResource;
}

/** GET /admin/users : recherche dans l'e-mail et le nom d'affichage. */
export class UsersQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

/**
 * POST /admin/users : invitation d'un compte par e-mail (Administrateur).
 * Le rôle n'est accepté que dans ce DTO et dans UpdateUserDto (CLAUDE.md
 * règle 1) ; `isActive` n'existe pas ici : un compte invité est actif.
 */
export class InviteUserDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn(ADMIN_ROLES)
  role!: AdminRole;

  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @Length(1, 120)
  @Matches(/\S/)
  displayName?: string | null;
}

/**
 * PATCH /admin/users/:id : rôle, activation, nom d'affichage. L'e-mail ne se
 * change pas ici (Supabase Auth). Personne ne modifie son propre rôle ni ne
 * se désactive (vérifié par le service).
 */
export class UpdateUserDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(ADMIN_ROLES)
  role?: AdminRole;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @Length(1, 120)
  @Matches(/\S/)
  displayName?: string | null;
}

/** GET /admin/audit-logs : filtres du journal (lecture seule). */
export class AuditLogsQueryDto extends PageQueryDto {
  @IsOptional()
  @MaxLength(80)
  @Matches(/^[a-z_]+(\.[a-z_]+)*$/)
  action?: string;

  @IsOptional()
  @MaxLength(80)
  @Matches(/^[a-z_]+$/)
  resource?: string;

  @IsOptional()
  @IsUUID()
  actorId?: string;

  /** Bornes ISO 8601 avec fuseau (ex. 2026-12-01T00:00:00Z). */
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/(Z|[+-]\d{2}:\d{2})$/)
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/(Z|[+-]\d{2}:\d{2})$/)
  to?: string;
}
