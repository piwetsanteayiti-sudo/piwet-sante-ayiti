import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { EditorialStore, type EditorialRow } from '../../common/editorial-store.js';
import { NOT_FOUND_MESSAGE, toHttpError, type ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { sanitizeRichText } from '../../common/sanitize.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import type { FounderTranslationDto, UpdateFounderDto } from './dto/admin-founder.dto.js';

interface FounderRow extends EditorialRow {
  full_name: string;
  profile_url: string | null;
  updated_at: string;
  founder_translations: {
    locale: Locale;
    role: string;
    education: string[];
    short_bio: string | null;
    biography: string | null;
    updated_at: string;
  }[];
}

const toAdminFounder = (row: FounderRow) => ({
  id: row.id,
  fullName: row.full_name,
  profileUrl: row.profile_url,
  portrait: null,
  status: row.status,
  publishedAt: row.published_at,
  updatedAt: row.updated_at,
  translations: (row.founder_translations ?? []).map((t) => ({
    locale: t.locale,
    role: t.role,
    education: t.education,
    shortBio: t.short_bio,
    biography: t.biography,
    updatedAt: t.updated_at,
  })),
});

export type AdminFounder = ReturnType<typeof toAdminFounder>;

/**
 * Administration du profil du fondateur (/admin/founder). Profil unique
 * créé par la migration : ni création ni suppression (matrice, note 5).
 */
@Injectable()
export class AdminFounderService {
  private readonly store: EditorialStore<FounderRow>;

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    audit: AuditService,
  ) {
    this.store = new EditorialStore<FounderRow>(supabase, audit, {
      table: 'founder_profile',
      translationTable: 'founder_translations',
      foreignKey: 'founder_id',
      columns: 'id, full_name, profile_url, status, published_at, updated_at',
      translationColumns: 'locale, role, education, short_bio, biography, updated_at',
      resource: 'founder_profile',
    });
  }

  private async profileId(): Promise<string> {
    const { data, error } = await this.supabase
      .from('founder_profile')
      .select('id')
      .eq('singleton', true)
      .maybeSingle<{ id: string }>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return data.id;
  }

  async get(): Promise<AdminFounder> {
    return toAdminFounder(await this.store.findById(await this.profileId()));
  }

  async update(admin: AdminContext, dto: UpdateFounderDto): Promise<AdminFounder> {
    return toAdminFounder(
      await this.store.update(admin, await this.profileId(), {
        ...(dto.fullName !== undefined && { full_name: dto.fullName.trim() }),
        ...(dto.profileUrl !== undefined && { profile_url: dto.profileUrl }),
      }),
    );
  }

  async translate(admin: AdminContext, locale: Locale, dto: FounderTranslationDto): Promise<AdminFounder> {
    return toAdminFounder(
      await this.store.upsertTranslation(admin, await this.profileId(), locale, {
        role: dto.role.trim(),
        education: dto.education.map((e) => e.trim()),
        short_bio: dto.shortBio ?? null,
        biography: sanitizeRichText(dto.biography),
      }),
    );
  }

  async setStatus(admin: AdminContext, status: ContentStatus): Promise<AdminFounder> {
    return toAdminFounder(await this.store.setStatus(admin, await this.profileId(), status));
  }
}
