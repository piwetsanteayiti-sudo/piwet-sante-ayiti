import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailModule, SmtpTransport } from '@nestjs/mail';
import { AdminNewsletterController } from './admin-newsletter.controller.js';
import { AdminNewsletterService } from './admin-newsletter.service.js';
import { DisabledMailTransport } from './mail/disabled.transport.js';
import { NewsletterMailer } from './mail/newsletter-mailer.service.js';
import { NewsletterController } from './newsletter.controller.js';
import { NewsletterService } from './newsletter.service.js';

/**
 * NewsletterModule (cahier § 14.1, M8) : inscription, double confirmation,
 * désabonnement et administration des abonnés. L'envoi passe par
 * @nestjs/mail : SMTP de l'institution si NEWSLETTER_ENABLED, sinon un
 * transport qui refuse tout envoi.
 */
@Module({
  imports: [
    MailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const enabled = config.get<boolean>('NEWSLETTER_ENABLED') === true;
        return {
          transport: enabled
            ? new SmtpTransport({ url: config.getOrThrow<string>('SMTP_URL') })
            : new DisabledMailTransport(),
          from: enabled ? config.getOrThrow<string>('MAIL_FROM').trim() : 'infolettre-desactivee@invalid.local',
        };
      },
    }),
  ],
  controllers: [NewsletterController, AdminNewsletterController],
  providers: [NewsletterMailer, NewsletterService, AdminNewsletterService],
  exports: [NewsletterMailer, NewsletterService],
})
export class NewsletterModule {}
