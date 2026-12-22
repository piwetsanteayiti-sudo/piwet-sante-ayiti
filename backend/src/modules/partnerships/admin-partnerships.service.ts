import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { CatalogAdmin } from '../../common/catalog.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import { PARTNERSHIP_AXIS_CATALOG, PARTNERSHIP_TYPE_CATALOG } from './partnerships.config.js';

/**
 * Administration des partenariats : types (/admin/partnerships/types) et
 * axes (/admin/partnerships/axes). Écritures auditées (partnership_type.*,
 * partnership_axis.*) ; les rôles sont vérifiés par les contrôleurs.
 */
@Injectable()
export class AdminPartnershipsService {
  readonly types: CatalogAdmin;
  readonly axes: CatalogAdmin;

  constructor(@Inject(SUPABASE_CLIENT) supabase: SupabaseClient, audit: AuditService) {
    this.types = new CatalogAdmin(supabase, audit, PARTNERSHIP_TYPE_CATALOG);
    this.axes = new CatalogAdmin(supabase, audit, PARTNERSHIP_AXIS_CATALOG);
  }
}
