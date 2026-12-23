import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseClient } from '@supabase/supabase-js';
import { NOT_FOUND_MESSAGE, toHttpError } from '../../common/editorial.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import type { NewsletterTokenDto, SubscribeDto } from './dto/newsletter.dto.js';
import { NewsletterMailer } from './mail/newsletter-mailer.service.js';
import { hashToken, newToken } from './newsletter-tokens.js';
import { CONSENT_VERSION } from './newsletter.config.js';

/** Réponse identique pour toute inscription acceptée (adresse nouvelle, connue ou piège). */
export interface SubscriptionReceipt {
  status: 'pending';
}

/** Message unique d'un lien inconnu, expiré ou déjà utilisé (aucun indice sur la cause). */
export const INVALID_LINK_MESSAGE = 'Lien invalide ou expiré';

/**
 * Inscription, confirmation et désabonnement (M8). Les décisions sont prises
 * atomiquement en base (fonctions private.newsletter_* de 0013, exécutables
 * par service_role seulement) ; seules les empreintes des jetons y sont
 * transmises. L'e-mail de confirmation part après la réponse : le temps de
 * réponse ne révèle pas si un e-mail a été envoyé, donc si l'adresse était
 * connue. Aucune donnée du corps n'est journalisée.
 */
@Injectable()
export class NewsletterService {
  private readonly enabled: boolean;
  private readonly dailyCap: number;

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly mailer: NewsletterMailer,
    config: ConfigService,
  ) {
    this.enabled = config.get<boolean>('NEWSLETTER_ENABLED') === true;
    this.dailyCap = config.get<number>('NEWSLETTER_DAILY_CAP') ?? 200;
  }

  /** Infolettre désactivée : les routes publiques n'existent pas (404). */
  assertEnabled(): void {
    if (!this.enabled) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }

  async subscribe(dto: SubscribeDto): Promise<SubscriptionReceipt> {
    this.assertEnabled();
    const receipt: SubscriptionReceipt = { status: 'pending' };
    // Champ piège rempli : même réponse, rien n'est enregistré ni envoyé.
    if (dto.website) return receipt;

    const tokens = { confirm: newToken(), unsubscribe: newToken() };
    const { data, error } = await this.supabase.schema('private').rpc('newsletter_subscribe', {
      p_email: dto.email,
      p_locale: dto.locale,
      p_consent_version: CONSENT_VERSION,
      p_confirm_hash: hashToken(tokens.confirm),
      p_unsubscribe_hash: hashToken(tokens.unsubscribe),
      p_daily_cap: this.dailyCap,
    });
    if (error) throw toHttpError(error);
    if (data === 'send') {
      // Après la réponse ; un échec d'envoi est journalisé (adresse masquée).
      void this.mailer.sendConfirmation(dto.email, dto.locale, tokens);
    }
    return receipt;
  }

  async confirm(dto: NewsletterTokenDto): Promise<{ status: 'confirmed' }> {
    this.assertEnabled();
    await this.callTokenFunction('newsletter_confirm', dto.token);
    return { status: 'confirmed' };
  }

  async unsubscribe(dto: NewsletterTokenDto): Promise<{ status: 'unsubscribed' }> {
    this.assertEnabled();
    await this.callTokenFunction('newsletter_unsubscribe', dto.token);
    return { status: 'unsubscribed' };
  }

  private async callTokenFunction(fn: 'newsletter_confirm' | 'newsletter_unsubscribe', token: string): Promise<void> {
    const param = fn === 'newsletter_confirm' ? 'p_confirm_hash' : 'p_unsubscribe_hash';
    const { data, error } = await this.supabase.schema('private').rpc(fn, { [param]: hashToken(token) });
    if (error) throw toHttpError(error);
    if (data !== 'ok') throw new BadRequestException(INVALID_LINK_MESSAGE);
  }
}
