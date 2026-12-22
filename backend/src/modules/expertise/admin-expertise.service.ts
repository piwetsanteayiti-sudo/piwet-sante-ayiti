import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { CatalogAdmin, type AdminCatalogItem } from '../../common/catalog.js';
import type { ListOptions, PageMeta } from '../../common/editorial-store.js';
import type { ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import type { CreateExpertiseDto, ExpertiseTranslationDto, UpdateExpertiseDto } from './dto/admin-expertise.dto.js';
import { EXPERTISE_CATALOG } from './expertise.config.js';

/** Administration des domaines d'expertise (/admin/expertise). */
@Injectable()
export class AdminExpertiseService {
  private readonly catalog: CatalogAdmin;

  constructor(@Inject(SUPABASE_CLIENT) supabase: SupabaseClient, audit: AuditService) {
    this.catalog = new CatalogAdmin(supabase, audit, EXPERTISE_CATALOG);
  }

  list(
    page: number,
    limit: number,
    status?: ContentStatus,
    options: ListOptions = {},
  ): Promise<{ data: AdminCatalogItem[]; meta: PageMeta }> {
    return this.catalog.list(page, limit, status, options);
  }

  get(id: string): Promise<AdminCatalogItem> {
    return this.catalog.get(id);
  }

  create(admin: AdminContext, dto: CreateExpertiseDto): Promise<AdminCatalogItem> {
    return this.catalog.create(admin, dto);
  }

  update(admin: AdminContext, id: string, dto: UpdateExpertiseDto): Promise<AdminCatalogItem> {
    return this.catalog.update(admin, id, dto);
  }

  translate(admin: AdminContext, id: string, locale: Locale, dto: ExpertiseTranslationDto): Promise<AdminCatalogItem> {
    const { name, ...rest } = dto;
    return this.catalog.translate(admin, id, locale, { label: name, ...rest });
  }

  setStatus(admin: AdminContext, id: string, status: ContentStatus): Promise<AdminCatalogItem> {
    return this.catalog.setStatus(admin, id, status);
  }
}
