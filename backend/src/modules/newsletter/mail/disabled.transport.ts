import { MailTransport, type MailTransportResult } from '@nestjs/mail';

/**
 * Transport utilisé quand l'infolettre est désactivée (NEWSLETTER_ENABLED
 * absent ou false) : aucun e-mail ne peut partir. Les routes publiques
 * répondent 404 avant d'en arriver là ; ce transport n'est qu'une barrière
 * de plus.
 */
export class DisabledMailTransport extends MailTransport {
  send(): Promise<MailTransportResult> {
    return Promise.reject(new Error('Envoi d’e-mails désactivé (NEWSLETTER_ENABLED)'));
  }
}
