import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import type { PageMeta } from '../../common/editorial-store.js';
import { NOT_FOUND_MESSAGE, nowIso, toHttpError } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import { CONTACT_SCHEMA, CONTACT_TABLE, type ContactStatus, type ContactSubject } from './contact.config.js';
import type { UpdateContactMessageDto } from './dto/contact.dto.js';

const RESOURCE = 'contact_message';
const LIST_COLUMNS = 'id, reference, full_name, email, organization, subject, locale, status, created_at, handled_at';
const DETAIL_COLUMNS = `${LIST_COLUMNS}, message, internal_notes, handled_by, updated_at`;

interface MessageRow {
  id: string;
  reference: string;
  full_name: string;
  email: string;
  organization: string;
  subject: ContactSubject;
  locale: Locale;
  status: ContactStatus;
  created_at: string;
  handled_at: string | null;
  message?: string;
  internal_notes?: string | null;
  handled_by?: string | null;
  updated_at?: string;
}

/** Message dans la liste d'administration (sans le texte du message). */
export interface ContactMessageSummary {
  id: string;
  reference: string;
  fullName: string;
  email: string;
  organization: string;
  subject: ContactSubject;
  locale: Locale;
  status: ContactStatus;
  createdAt: string;
  handledAt: string | null;
}

/** Message complet (détail d'administration). */
export interface ContactMessageDetail extends ContactMessageSummary {
  message: string;
  internalNotes: string | null;
  handledBy: string | null;
  updatedAt: string;
}

/**
 * Administration des messages de contact (/admin/contact-messages,
 * Administrateur seul, matrice note 10). Données Confidentielles : colonnes
 * explicites, aucun contenu dans les journaux ni dans l'audit (seulement
 * l'identifiant, les noms de champs et les états).
 */
@Injectable()
export class AdminContactMessagesService {
  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly audit: AuditService,
  ) {}

  private get table() {
    return this.supabase.schema(CONTACT_SCHEMA).from(CONTACT_TABLE);
  }

  /** Messages du plus récent au plus ancien, filtrables par état. */
  async list(page: number, limit: number, status?: ContactStatus): Promise<{ data: ContactMessageSummary[]; meta: PageMeta }> {
    const from = (page - 1) * limit;
    let query = this.table.select(LIST_COLUMNS, { count: 'exact' });
    if (status) query = query.eq('status', status);
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, from + limit - 1)
      .returns<MessageRow[]>();
    if (error) throw toHttpError(error);
    const total = count ?? 0;
    return {
      data: (data ?? []).map(toSummary),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async get(id: string): Promise<ContactMessageDetail> {
    const { data, error } = await this.table.select(DETAIL_COLUMNS).eq('id', id).maybeSingle<MessageRow>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return toDetail(data);
  }

  /**
   * Change l'état et/ou les notes internes. Passer à « traité » enregistre
   * l'administrateur et la date de traitement.
   */
  async update(admin: AdminContext, id: string, dto: UpdateContactMessageDto): Promise<ContactMessageDetail> {
    if (dto.status === undefined && dto.internalNotes === undefined) {
      throw new BadRequestException('Aucune modification demandée');
    }
    const current = await this.get(id);
    const values: Record<string, unknown> = {};
    const statusChanged = dto.status !== undefined && dto.status !== current.status;
    if (statusChanged) {
      values.status = dto.status;
      if (dto.status === 'handled') {
        values.handled_at = nowIso();
        values.handled_by = admin.profileId;
      }
    }
    if (dto.internalNotes !== undefined) values.internal_notes = dto.internalNotes?.trim() || null;
    if (Object.keys(values).length === 0) return current;

    const { error } = await this.table.update(values).eq('id', id);
    if (error) throw toHttpError(error);
    if (statusChanged) {
      await this.audit.record(admin, `${RESOURCE}.status_change`, RESOURCE, id, { from: current.status, to: dto.status });
    }
    if (dto.internalNotes !== undefined) {
      await this.audit.record(admin, `${RESOURCE}.update`, RESOURCE, id, { fields: ['internal_notes'] });
    }
    return this.get(id);
  }

  /** Suppression (demande de la personne concernée, matrice note 13). */
  async remove(admin: AdminContext, id: string): Promise<void> {
    const { data, error } = await this.table.delete().eq('id', id).select('id').maybeSingle<{ id: string }>();
    if (error) throw toHttpError(error);
    if (!data) throw new NotFoundException(NOT_FOUND_MESSAGE);
    await this.audit.record(admin, `${RESOURCE}.delete`, RESOURCE, id);
  }
}

function toSummary(row: MessageRow): ContactMessageSummary {
  return {
    id: row.id,
    reference: row.reference,
    fullName: row.full_name,
    email: row.email,
    organization: row.organization,
    subject: row.subject,
    locale: row.locale,
    status: row.status,
    createdAt: row.created_at,
    handledAt: row.handled_at,
  };
}

function toDetail(row: MessageRow): ContactMessageDetail {
  return {
    ...toSummary(row),
    message: row.message ?? '',
    internalNotes: row.internal_notes ?? null,
    handledBy: row.handled_by ?? null,
    updatedAt: row.updated_at ?? row.created_at,
  };
}
