import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/roles.js';
import { NewsletterTokenDto, SubscribeDto } from './dto/newsletter.dto.js';
import { SUBSCRIBE_THROTTLE, TOKEN_THROTTLE } from './newsletter.config.js';
import { NewsletterService, type SubscriptionReceipt } from './newsletter.service.js';

/**
 * Infolettre, routes publiques (cahier § 9, § 16.1 ; M8). Autorisées par
 * CLAUDE.md règle 1 (décision du 22/12/2026) : DTO strict, débit renforcé,
 * 404 tant que l'infolettre est désactivée (NEWSLETTER_ENABLED).
 */
@Controller('newsletter')
export class NewsletterController {
  constructor(private readonly newsletter: NewsletterService) {}

  /**
   * Inscription : réponse 202 identique que l'adresse soit nouvelle, déjà
   * inscrite ou désabonnée ; l'e-mail de confirmation part ensuite, au plus
   * une fois par heure et par adresse. 5 requêtes par minute et par IP.
   */
  @Post('subscriptions')
  @Public()
  @Throttle({ default: SUBSCRIBE_THROTTLE })
  @HttpCode(202)
  subscribe(@Body() dto: SubscribeDto): Promise<SubscriptionReceipt> {
    return this.newsletter.subscribe(dto);
  }

  /** Confirmation (lien de l'e-mail) : 200, ou 400 « Lien invalide ou expiré ». 10/min/IP. */
  @Post('confirmations')
  @Public()
  @Throttle({ default: TOKEN_THROTTLE })
  @HttpCode(200)
  confirm(@Body() dto: NewsletterTokenDto): Promise<{ status: 'confirmed' }> {
    return this.newsletter.confirm(dto);
  }

  /** Désabonnement (lien de l'e-mail) : 200, ou 400 « Lien invalide ou expiré ». 10/min/IP. */
  @Post('unsubscriptions')
  @Public()
  @Throttle({ default: TOKEN_THROTTLE })
  @HttpCode(200)
  unsubscribe(@Body() dto: NewsletterTokenDto): Promise<{ status: 'unsubscribed' }> {
    return this.newsletter.unsubscribe(dto);
  }
}
