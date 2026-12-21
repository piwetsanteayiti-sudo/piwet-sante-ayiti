import { Module } from '@nestjs/common';
import { AdminContactMessagesController } from './admin-contact-messages.controller.js';
import { AdminContactMessagesService } from './admin-contact-messages.service.js';
import { ContactController } from './contact.controller.js';
import { ContactService } from './contact.service.js';

/** ContactModule (cahier § 14.1) : formulaire public et traitement des messages. */
@Module({
  controllers: [ContactController, AdminContactMessagesController],
  providers: [ContactService, AdminContactMessagesService],
})
export class ContactModule {}
