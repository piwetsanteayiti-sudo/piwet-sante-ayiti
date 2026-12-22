import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { toHttpError } from '../../common/editorial.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { CONTACT_SCHEMA, CONTACT_TABLE } from './contact.config.js';
import type { CreateContactMessageDto } from './dto/contact.dto.js';

/** Réponse de POST /contact : la référence courte à afficher dans la confirmation (§ 9.3). */
export interface ContactReceipt {
  reference: string;
}

/**
 * Enregistrement des messages de contact (POST /contact). Rien du message
 * n'est journalisé (politique-securite.md § 8.2, M17). Aucune adresse IP
 * n'est enregistrée ; la limite de débit est tenue par le contrôleur.
 */
@Injectable()
export class ContactService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async create(dto: CreateContactMessageDto): Promise<ContactReceipt> {
    // Honeypot rempli : même réponse qu'un envoi réel, rien n'est enregistré.
    if (dto.website) return { reference: decoyReference() };

    const { data, error } = await this.supabase
      .schema(CONTACT_SCHEMA)
      .from(CONTACT_TABLE)
      .insert({
        full_name: dto.fullName,
        email: dto.email,
        organization: dto.organization,
        subject: dto.subject ?? 'general',
        message: dto.message,
        locale: dto.locale,
      })
      .select('reference')
      .single<ContactReceipt>();
    if (error) throw toHttpError(error);
    return { reference: data.reference };
  }
}

/** Référence de même forme que celles de la base (C- et 8 chiffres hexadécimaux). */
function decoyReference(): string {
  return `C-${randomBytes(4).toString('hex').toUpperCase()}`;
}
