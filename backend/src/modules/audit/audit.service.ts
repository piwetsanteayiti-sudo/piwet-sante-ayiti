import { Inject, Injectable, Logger } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';

/** Métadonnées minimales : noms de champs, langue, statuts. Jamais de contenu. */
export interface AuditMetadata {
  fields?: string[];
  locale?: string;
  from?: string;
  to?: string;
  /** Date de parution choisie (actualités programmées). */
  publishedAt?: string;
  /** Réseau social modifié (paramètres). */
  network?: string;
  /** Nombre de lignes concernées (export des abonnés à l'infolettre, M8). */
  count?: number;
}

/**
 * Journal d'audit (private.audit_logs, ajout seul). Chaque action sensible de
 * l'administration y est inscrite (politique-securite.md § 8.3). Les textes
 * saisis ne sont jamais copiés dans le journal.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async record(
    admin: AdminContext,
    action: string,
    resource: string,
    resourceId: string | null,
    metadata: AuditMetadata = {},
  ): Promise<void> {
    const { error } = await this.supabase.schema('private').from('audit_logs').insert({
      actor_id: admin.profileId,
      action,
      resource,
      resource_id: resourceId,
      metadata,
    });
    if (error) {
      // La modification est déjà enregistrée (pas de transaction via
      // PostgREST) : l'échec est signalé (500) et journalisé sans détail.
      this.logger.error(`Écriture du journal d'audit impossible (${action})`);
      throw new Error("Écriture du journal d'audit impossible");
    }
  }
}
