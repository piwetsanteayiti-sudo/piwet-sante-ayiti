import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { NOT_FOUND_MESSAGE, toHttpError } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import type { SocialNetwork, UpdateSettingsDto, UpdateSocialLinkDto } from './dto/admin-settings.dto.js';

interface SettingsRow {
  id: string;
  site_name: string;
  default_locale: Locale;
  email: string;
  phones: string[];
  updated_at: string;
}

interface SocialLinkRow {
  id: string;
  network: SocialNetwork;
  url: string | null;
  sort_order: number;
  visible: boolean;
  updated_at: string;
}

export interface AdminSocialLink {
  network: SocialNetwork;
  url: string | null;
  sortOrder: number;
  visible: boolean;
  updatedAt: string;
}

export interface AdminSettings {
  siteName: string;
  defaultLocale: Locale;
  email: string;
  phones: string[];
  updatedAt: string;
  socialLinks: AdminSocialLink[];
}

const SETTINGS_COLUMNS = 'id, site_name, default_locale, email, phones, updated_at';
const LINK_COLUMNS = 'id, network, url, sort_order, visible, updated_at';

/**
 * Paramètres du site (/admin/settings, cahier § 11.1 « Paramètres ») :
 * coordonnées, langue par défaut, réseaux sociaux. Administrateur seulement
 * (matrice, note 15). Chaque modification est auditée (noms des champs).
 */
@Injectable()
export class AdminSettingsService {
  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<AdminSettings> {
    const [settings, links] = await Promise.all([
      this.supabase.from('site_settings').select(SETTINGS_COLUMNS).eq('singleton', true).maybeSingle<SettingsRow>(),
      this.supabase
        .from('social_links')
        .select(LINK_COLUMNS)
        .order('sort_order', { ascending: true })
        .order('network', { ascending: true })
        .returns<SocialLinkRow[]>(),
    ]);
    if (settings.error) throw toHttpError(settings.error);
    if (links.error) throw toHttpError(links.error);
    if (!settings.data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return toAdmin(settings.data, links.data ?? []);
  }

  async update(admin: AdminContext, dto: UpdateSettingsDto): Promise<AdminSettings> {
    const values: Record<string, unknown> = {
      ...(dto.siteName !== undefined && { site_name: dto.siteName.trim() }),
      ...(dto.defaultLocale !== undefined && { default_locale: dto.defaultLocale }),
      ...(dto.email !== undefined && { email: dto.email }),
      ...(dto.phones !== undefined && { phones: dto.phones.map((p) => p.trim()) }),
    };
    const fields = Object.keys(values);
    if (fields.length === 0) return this.get();
    const { data, error } = await this.supabase
      .from('site_settings')
      .update(values)
      .eq('singleton', true)
      .select('id')
      .maybeSingle<{ id: string }>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    await this.audit.record(admin, 'settings.update', 'site_settings', data.id, { fields });
    return this.get();
  }

  async updateSocialLink(admin: AdminContext, network: SocialNetwork, dto: UpdateSocialLinkDto): Promise<AdminSettings> {
    const { data: current, error: readError } = await this.supabase
      .from('social_links')
      .select(LINK_COLUMNS)
      .eq('network', network)
      .maybeSingle<SocialLinkRow>();
    if (readError) throw toHttpError(readError);
    if (!current) throw new NotFoundException(NOT_FOUND_MESSAGE);

    const values: Record<string, unknown> = {
      ...(dto.url !== undefined && { url: dto.url }),
      ...(dto.sortOrder !== undefined && { sort_order: dto.sortOrder }),
      ...(dto.visible !== undefined && { visible: dto.visible }),
    };
    // Sans URL, un lien ne peut pas être visible (CHECK social_links_visible_exige_url).
    if (dto.url === null && dto.visible === undefined) values.visible = false;
    const fields = Object.keys(values);
    if (fields.length === 0) return this.get();
    const url = dto.url !== undefined ? dto.url : current.url;
    if ((values.visible ?? current.visible) && !url) {
      throw new BadRequestException('Un lien visible exige une URL');
    }

    const { error } = await this.supabase.from('social_links').update(values).eq('id', current.id);
    if (error) throw toHttpError(error);
    await this.audit.record(admin, 'social_link.update', 'social_links', current.id, { fields, network });
    return this.get();
  }
}

function toAdmin(row: SettingsRow, links: SocialLinkRow[]): AdminSettings {
  return {
    siteName: row.site_name,
    defaultLocale: row.default_locale,
    email: row.email,
    phones: row.phones ?? [],
    updatedAt: row.updated_at,
    socialLinks: links.map((l) => ({
      network: l.network,
      url: l.url,
      sortOrder: l.sort_order,
      visible: l.visible,
      updatedAt: l.updated_at,
    })),
  };
}
