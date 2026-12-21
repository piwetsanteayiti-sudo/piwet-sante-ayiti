import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/roles.js';
import { CONTACT_THROTTLE } from './contact.config.js';
import { ContactService, type ContactReceipt } from './contact.service.js';
import { CreateContactMessageDto } from './dto/contact.dto.js';

/** Formulaire de contact (cahier § 9.3, § 16.1). */
@Controller('contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  /**
   * Route publique autorisée par CLAUDE.md (règle 1) : DTO strict, débit
   * renforcé (5 par minute et par adresse IP → 429), champ piège. Le
   * visiteur ne relit jamais ce qu'il a envoyé (matrice note 11).
   */
  @Post()
  @Public()
  @Throttle({ default: CONTACT_THROTTLE })
  @HttpCode(201)
  create(@Body() dto: CreateContactMessageDto): Promise<ContactReceipt> {
    return this.contact.create(dto);
  }
}
