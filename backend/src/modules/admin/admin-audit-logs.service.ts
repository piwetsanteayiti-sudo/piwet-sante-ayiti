import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { PageMeta } from '../../common/editorial-store.js';
import { toHttpError } from '../../common/editorial.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { PRIVATE_SCHEMA } from './admin.constants.js';
import type { AuditLogsQueryDto } from './dto/admin.dto.js';

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  action: string;
  resource: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  action: string;
  resource: string;
  resourceId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  /** null : action système (ex. purge planifiée). */
  actor: { id: string; displayName: string | null } | null;
}

/**
 * Journal d'audit en lecture seule (/admin/audit-logs, Administrateur ;
 * matrice notes 20 et 21). Aucune route d'écriture : les entrées sont créées
 * par AuditService et ne se modifient ni ne se suppriment par l'API.
 */
@Injectable()
export class AdminAuditLogsService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async list(query: AuditLogsQueryDto): Promise<{ data: AdminAuditLog[]; meta: PageMeta }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const from = (page - 1) * limit;

    let request = this.supabase
      .schema(PRIVATE_SCHEMA)
      .from('audit_logs')
      .select('id, actor_id, action, resource, resource_id, metadata, created_at', { count: 'exact' });
    if (query.action) request = request.eq('action', query.action);
    if (query.resource) request = request.eq('resource', query.resource);
    if (query.actorId) request = request.eq('actor_id', query.actorId);
    if (query.from) request = request.gte('created_at', new Date(query.from).toISOString());
    if (query.to) request = request.lte('created_at', new Date(query.to).toISOString());

    const { data, error, count } = await request
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + limit - 1)
      .returns<AuditLogRow[]>();
    if (error) throw toHttpError(error);

    const rows = data ?? [];
    const names = await this.actorNames(rows);
    const total = count ?? 0;
    return {
      data: rows.map((row) => ({
        id: row.id,
        action: row.action,
        resource: row.resource,
        resourceId: row.resource_id,
        metadata: row.metadata ?? {},
        createdAt: row.created_at,
        actor: row.actor_id ? { id: row.actor_id, displayName: names.get(row.actor_id) ?? null } : null,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /** Noms d'affichage des auteurs (jamais l'e-mail). */
  private async actorNames(rows: AuditLogRow[]): Promise<Map<string, string | null>> {
    const ids = [...new Set(rows.map((r) => r.actor_id).filter((id): id is string => !!id))];
    if (ids.length === 0) return new Map();
    const { data, error } = await this.supabase
      .schema(PRIVATE_SCHEMA)
      .from('admin_profiles')
      .select('id, display_name')
      .in('id', ids)
      .returns<{ id: string; display_name: string | null }[]>();
    if (error) throw toHttpError(error);
    return new Map((data ?? []).map((p) => [p.id, p.display_name]));
  }
}
