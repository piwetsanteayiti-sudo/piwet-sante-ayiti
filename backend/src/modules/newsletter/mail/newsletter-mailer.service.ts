import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Mailer } from '@nestjs/mail';
import { parseCorsOrigins } from '../../../config/env.validation.js';
import { maskEmail } from '../../../common/mask-email.js';
import type { Locale } from '../../../common/locale.js';
import { CONFIRM_PAGE, UNSUBSCRIBE_PAGE } from '../newsletter.config.js';
import { confirmationMail } from './confirmation-mail.js';

/**
 * Envoi des e-mails de l'infolettre (M8). Les liens pointent vers les pages
 * du site (première origine de CORS_ORIGINS, comme les invitations), le
 * jeton dans le fragment #jeton=… : il n'est jamais envoyé à un serveur par
 * le navigateur, ni écrit dans un journal d'accès.
 * Journaux : adresse masquée et nom de l'erreur seulement (règle 4).
 */
@Injectable()
export class NewsletterMailer {
  private readonly logger = new Logger('Infolettre');
  private readonly site: string;

  constructor(
    private readonly mailer: Mailer,
    config: ConfigService,
  ) {
    this.site = parseCorsOrigins(config.getOrThrow<string>('CORS_ORIGINS'))[0];
  }

  /** Liens de confirmation et de désabonnement dans la langue de l'inscription. */
  links(locale: Locale, confirmToken: string, unsubscribeToken: string): { confirm: string; unsubscribe: string } {
    return {
      confirm: `${this.site}/${locale}/${CONFIRM_PAGE}#jeton=${confirmToken}`,
      unsubscribe: `${this.site}/${locale}/${UNSUBSCRIBE_PAGE}#jeton=${unsubscribeToken}`,
    };
  }

  /** Envoie l'e-mail de confirmation ; false (sans lever) en cas d'échec définitif. */
  async sendConfirmation(email: string, locale: Locale, tokens: { confirm: string; unsubscribe: string }): Promise<boolean> {
    try {
      await this.mailer.send(confirmationMail(email, locale, this.links(locale, tokens.confirm, tokens.unsubscribe)));
      return true;
    } catch (error) {
      const name = error instanceof Error ? error.constructor.name : 'Erreur';
      this.logger.warn(`Échec de l'envoi de la confirmation à ${maskEmail(email)} (${name})`);
      return false;
    }
  }
}
