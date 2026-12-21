import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { AdminPublicationsController } from './admin-publications.controller.js';
import { AdminPublicationsService } from './admin-publications.service.js';
import { PublicationsController } from './publications.controller.js';
import { PublicationsService } from './publications.service.js';

/** PublicationsModule (cahier § 14.1) : catalogue public et administration. */
@Module({
  imports: [MediaModule],
  controllers: [PublicationsController, AdminPublicationsController],
  providers: [PublicationsService, AdminPublicationsService],
})
export class PublicationsModule {}
