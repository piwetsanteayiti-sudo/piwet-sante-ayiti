import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseClient } from '@supabase/supabase-js';
import type { AdminRole } from '../../auth/roles.js';
import type { PageMeta } from '../../common/editorial-store.js';
import { NOT_FOUND_MESSAGE, toHttpError } from '../../common/editorial.js';
import type { AdminContext } from '../../common/request-context.js';
import { parseCorsOrigins } from '../../config/env.validation.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import { PRIVATE_SCHEMA } from './admin.constants.js';
import type { InviteUserDto, UpdateUserDto } from './dto/admin.dto.js';

interface AdminUserRow {
  id: string;
  user_id: string;
  email: string | null;
  display_name: string | null;
  role: AdminRole;
  is_active: boolean;
  mfa_enabled: boolean;
  last_sign_in_at: string | null;
  created_at: string;
  updated_at: string;
  total: number;
}

export interface AdminUser {
  id: string;
  email: string | null;
  displayName: string | null;
  role: AdminRole;
  isActive: boolean;
  mfaEnabled: boolean;
  lastSignInAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** true pour le compte qui fait la requête (pas de changement de rôle sur soi). */
  isSelf: boolean;
}

/** Blocage Supabase Auth d'un compte désactivé (~100 ans) ; « none » le lève. */
const BAN_DURATION = '876000h';
const LAST_ADMIN_MESSAGE = 'Au moins un administrateur actif est requis';

/**
 * Comptes d'administration (/admin/users, Administrateur ; matrice notes 16
 * à 19). L'e-mail vit dans Supabase Auth : il est lu par la fonction
 * private.admin_users (0009) et jamais copié dans le journal d'audit.
 * Les appels à l'API d'administration de Supabase Auth (invitation, blocage)
 * se font ici, côté serveur, avec la clé service_role.
 */
@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);
  private readonly inviteRedirect: string;

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    // Première origine autorisée (CORS_ORIGINS) : le lien d'invitation ne
    // renvoie que vers le frontend du projet.
    this.inviteRedirect = `${parseCorsOrigins(config.getOrThrow<string>('CORS_ORIGINS'))[0]}/admin`;
  }

  async list(admin: AdminContext, page: number, limit: number, q?: string): Promise<{ data: AdminUser[]; meta: PageMeta }> {
    const rows = await this.query({ p_q: q?.trim() || null, p_limit: limit, p_offset: (page - 1) * limit });
    const total = Number(rows[0]?.total ?? 0);
    return {
      data: rows.map((row) => toAdmin(row, admin)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async get(admin: AdminContext, id: string): Promise<AdminUser> {
    return toAdmin(await this.findRow(id), admin);
  }

  /**
   * Invitation : Supabase Auth crée le compte et envoie le lien ; le profil
   * est créé ensuite. Si le profil échoue, le compte Auth tout juste créé est
   * supprimé (pas de compte orphelin).
   */
  async invite(admin: AdminContext, dto: InviteUserDto): Promise<AdminUser> {
    const { data, error } = await this.supabase.auth.admin.inviteUserByEmail(dto.email, {
      redirectTo: this.inviteRedirect,
    });
    if (error || !data?.user) {
      if (isAlreadyRegistered(error)) throw new ConflictException('Un compte existe déjà pour cette adresse');
      this.logger.error('Invitation Supabase Auth impossible');
      throw new Error('Invitation impossible');
    }

    const { data: profile, error: insertError } = await this.supabase
      .schema(PRIVATE_SCHEMA)
      .from('admin_profiles')
      .insert({ user_id: data.user.id, role: dto.role, display_name: dto.displayName?.trim() ?? null })
      .select('id')
      .single<{ id: string }>();
    if (insertError || !profile) {
      const { error: cleanupError } = await this.supabase.auth.admin.deleteUser(data.user.id);
      if (cleanupError) this.logger.error('Compte invité sans profil : suppression impossible');
      throw insertError ? toHttpError(insertError) : new Error('Création du profil impossible');
    }

    await this.audit.record(admin, 'user.invite', 'admin_profiles', profile.id, { to: dto.role });
    return this.get(admin, profile.id);
  }

  async update(admin: AdminContext, id: string, dto: UpdateUserDto): Promise<AdminUser> {
    const target = await this.findRow(id);
    const roleChange = dto.role !== undefined && dto.role !== target.role;
    const activeChange = dto.isActive !== undefined && dto.isActive !== target.is_active;
    const nameChange = dto.displayName !== undefined && (dto.displayName?.trim() ?? null) !== target.display_name;

    if (target.id === admin.profileId && (roleChange || activeChange)) {
      throw new ForbiddenException('Vous ne pouvez pas modifier votre propre rôle ni désactiver votre compte');
    }
    const losesAdmin = target.role === 'admin' && target.is_active && (roleChange || dto.isActive === false);
    if (losesAdmin && !(await this.hasOtherActiveAdmin(target.id))) {
      throw new ConflictException(LAST_ADMIN_MESSAGE);
    }

    const values: Record<string, unknown> = {
      ...(roleChange && { role: dto.role }),
      ...(activeChange && { is_active: dto.isActive }),
      ...(nameChange && { display_name: dto.displayName?.trim() ?? null }),
    };
    if (Object.keys(values).length === 0) return toAdmin(target, admin);

    await this.writeProfile(id, values);

    if (activeChange) {
      // Désactiver bloque aussi le compte Supabase Auth (matrice note 18) ;
      // en cas d'échec, le profil revient à son état précédent.
      const { error } = await this.supabase.auth.admin.updateUserById(target.user_id, {
        ban_duration: dto.isActive ? 'none' : BAN_DURATION,
      });
      if (error) {
        await this.writeProfile(id, { is_active: target.is_active }).catch(() => undefined);
        this.logger.error('Blocage ou déblocage Supabase Auth impossible');
        throw new Error('Mise à jour du compte impossible');
      }
    }

    if (roleChange) {
      await this.audit.record(admin, 'user.role_change', 'admin_profiles', id, { from: target.role, to: dto.role });
    }
    if (activeChange) {
      await this.audit.record(admin, dto.isActive ? 'user.reactivate' : 'user.deactivate', 'admin_profiles', id);
    }
    if (nameChange) {
      await this.audit.record(admin, 'user.update', 'admin_profiles', id, { fields: ['display_name'] });
    }
    return this.get(admin, id);
  }

  private async writeProfile(id: string, values: Record<string, unknown>): Promise<void> {
    const { error } = await this.supabase.schema(PRIVATE_SCHEMA).from('admin_profiles').update(values).eq('id', id);
    if (error) {
      // 23514 : garde-fou SQL du dernier Administrateur actif (0009), en cas
      // de changements simultanés passés entre le contrôle et l'écriture.
      if (error.code === '23514') throw new ConflictException(LAST_ADMIN_MESSAGE);
      throw toHttpError(error);
    }
  }

  private async hasOtherActiveAdmin(exceptId: string): Promise<boolean> {
    const { data, error } = await this.supabase
      .schema(PRIVATE_SCHEMA)
      .from('admin_profiles')
      .select('id')
      .eq('role', 'admin')
      .eq('is_active', true)
      .neq('id', exceptId)
      .limit(1)
      .returns<{ id: string }[]>();
    if (error) throw toHttpError(error);
    return (data ?? []).length > 0;
  }

  private async findRow(id: string): Promise<AdminUserRow> {
    const [row] = await this.query({ p_id: id, p_limit: 1, p_offset: 0 });
    if (!row) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return row;
  }

  private async query(params: Record<string, unknown>): Promise<AdminUserRow[]> {
    const { data, error } = await this.supabase.schema(PRIVATE_SCHEMA).rpc('admin_users', params);
    if (error) throw toHttpError(error);
    return (data ?? []) as AdminUserRow[];
  }
}

function isAlreadyRegistered(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { status, code } = error as { status?: number; code?: string };
  return status === 422 || code === 'email_exists' || code === 'user_already_exists';
}

function toAdmin(row: AdminUserRow, admin: AdminContext): AdminUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    isActive: row.is_active,
    mfaEnabled: row.mfa_enabled,
    lastSignInAt: row.last_sign_in_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isSelf: row.id === admin.profileId,
  };
}
