import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { containsPattern, type PageMeta } from '../../common/editorial-store.js';
import { NOT_FOUND_MESSAGE, nowIso, toHttpError } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import { SUBSCRIBER_STATUSES, type SubscriberStatus } from './dto/newsletter.dto.js';
import { toCsv } from './newsletter-csv.js';

const RESOURCE = 'newsletter_subscriber';
/** Colonnes explicites : jamais les empreintes de jetons ni leurs dates d'expiration. */
const COLUMNS = 'id, email, locale, status, consent_version, consent_at, confirmed_at, unsubscribed_at, created_at';
/** Lignes lues par lot pour l'export, et plafond total. */
const EXPORT_BATCH = 1000;
const EXPORT_MAX = 50_000;

interface SubscriberRow {
  id: string;
  email: string;
  locale: Locale;
  status: SubscriberStatus;
  consent_version: string;
  consent_at: string;
  confirmed_at: string | null;
  unsubscribed_at: string | null;
  created_at: string;
}

export interface SubscriberSummary {
  id: string;
  email: string;
  locale: Locale;
  status: SubscriberStatus;
  consentVersion: string;
  consentAt: string;
  confirmedAt: string | null;
  unsubscribedAt: string | null;
  createdAt: string;
}

export interface SubscriberPage {
  data: SubscriberSummary[];
  meta: PageMeta;
  /** Nombre d'abonnés par statut (sans filtre ni recherche). */
  counts: Record<SubscriberStatus, number>;
}

/**
 * Administration de l'infolettre (/admin/newsletter, Administrateur seul,
 * matrice « Infolettre », notes 13 et 14). Données Confidentielles :
 * colonnes explicites, aucune adresse dans les journaux ni dans l'audit
 * (seulement l'identifiant, les statuts et le nombre de lignes exportées).
 */
@Injectable()
export class AdminNewsletterService {
  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly audit: AuditService,
  ) {}

  private get table() {
    return this.supabase.schema('private').from('newsletter_subscribers');
  }

  /** Abonnés du plus récent au plus ancien, avec les compteurs par statut. */
  async list(page: number, limit: number, status?: SubscriberStatus, q?: string): Promise<SubscriberPage> {
    const from = (page - 1) * limit;
    let query = this.table.select(COLUMNS, { count: 'exact' });
    if (status) query = query.eq('status', status);
    if (q) query = query.ilike('email', containsPattern(q.toLowerCase()));
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, from + limit - 1)
      .returns<SubscriberRow[]>();
    if (error) throw toHttpError(error);
    const total = count ?? 0;
    return {
      data: (data ?? []).map(toSummary),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
      counts: await this.counts(),
    };
  }

  private async counts(): Promise<Record<SubscriberStatus, number>> {
    const entries = await Promise.all(
      SUBSCRIBER_STATUSES.map(async (status) => {
        const { error, count } = await this.table.select('id', { count: 'exact', head: true }).eq('status', status);
        if (error) throw toHttpError(error);
        return [status, count ?? 0] as const;
      }),
    );
    return Object.fromEntries(entries) as Record<SubscriberStatus, number>;
  }

  /** Désabonnement par l'Administrateur (matrice note 14) ; sans effet s'il l'est déjà. */
  async unsubscribe(admin: AdminContext, id: string): Promise<SubscriberSummary> {
    const current = await this.get(id);
    if (current.status === 'unsubscribed') return current;
    const { data, error } = await this.table
      .update({ status: 'unsubscribed', unsubscribed_at: nowIso(), confirm_token_hash: null, confirm_expires_at: null })
      .eq('id', id)
      .select(COLUMNS)
      .maybeSingle<SubscriberRow>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    await this.audit.record(admin, `${RESOURCE}.unsubscribe`, RESOURCE, id, { from: current.status });
    return toSummary(data);
  }

  /** Suppression sur demande de la personne concernée (matrice note 13). */
  async remove(admin: AdminContext, id: string): Promise<void> {
    const { data, error } = await this.table.delete().eq('id', id).select('id').maybeSingle<{ id: string }>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    await this.audit.record(admin, `${RESOURCE}.delete`, RESOURCE, id);
  }

  /**
   * Export CSV des abonnés confirmés (adresse, langue, date de confirmation),
   * à charger dans l'outil d'envoi choisi par l'institution. Audité avec le
   * nombre de lignes seulement.
   */
  async exportConfirmed(admin: AdminContext): Promise<string> {
    const rows: SubscriberRow[] = [];
    for (let from = 0; from < EXPORT_MAX; from += EXPORT_BATCH) {
      const { data, error } = await this.table
        .select(COLUMNS)
        .eq('status', 'confirmed')
        .order('confirmed_at', { ascending: true })
        .range(from, from + EXPORT_BATCH - 1)
        .returns<SubscriberRow[]>();
      if (error) throw toHttpError(error);
      rows.push(...(data ?? []));
      if (!data || data.length < EXPORT_BATCH) break;
    }
    await this.audit.record(admin, `${RESOURCE}.export`, RESOURCE, null, { count: rows.length });
    return toCsv(
      ['email', 'langue', 'date_confirmation'],
      rows.map((r) => [r.email, r.locale, r.confirmed_at]),
    );
  }

  private async get(id: string): Promise<SubscriberSummary> {
    const { data, error } = await this.table.select(COLUMNS).eq('id', id).maybeSingle<SubscriberRow>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return toSummary(data);
  }
}

function toSummary(row: SubscriberRow): SubscriberSummary {
  return {
    id: row.id,
    email: row.email,
    locale: row.locale,
    status: row.status,
    consentVersion: row.consent_version,
    consentAt: row.consent_at,
    confirmedAt: row.confirmed_at,
    unsubscribedAt: row.unsubscribed_at,
    createdAt: row.created_at,
  };
}
