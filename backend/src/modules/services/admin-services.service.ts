import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { CatalogAdmin, type AdminCatalogItem } from '../../common/catalog.js';
import type { ListOptions, PageMeta } from '../../common/editorial-store.js';
import type { ContentStatus } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import type { CreateServiceDto, ServiceTranslationDto, UpdateServiceDto } from './dto/admin-service.dto.js';
import { SERVICES_CATALOG } from './services.config.js';

/** Administration des services (/admin/services). */
@Injectable()
export class AdminServicesService {
  private readonly catalog: CatalogAdmin;

  constructor(@Inject(SUPABASE_CLIENT) supabase: SupabaseClient, audit: AuditService) {
    this.catalog = new CatalogAdmin(supabase, audit, SERVICES_CATALOG);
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

  create(admin: AdminContext, dto: CreateServiceDto): Promise<AdminCatalogItem> {
    return this.catalog.create(admin, dto);
  }

  update(admin: AdminContext, id: string, dto: UpdateServiceDto): Promise<AdminCatalogItem> {
    return this.catalog.update(admin, id, dto);
  }

  translate(admin: AdminContext, id: string, locale: Locale, dto: ServiceTranslationDto): Promise<AdminCatalogItem> {
    const { title, ...rest } = dto;
    return this.catalog.translate(admin, id, locale, { label: title, ...rest });
  }

  setStatus(admin: AdminContext, id: string, status: ContentStatus): Promise<AdminCatalogItem> {
    return this.catalog.setStatus(admin, id, status);
  }
}
