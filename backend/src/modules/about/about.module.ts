import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module.js';
import { AboutController } from './about.controller.js';
import { AboutService } from './about.service.js';
import { AdminAboutController } from './admin-about.controller.js';
import { AdminAboutService } from './admin-about.service.js';

/** AboutModule (cahier § 14.1) : page À propos, valeurs et gouvernance. */
@Module({
  imports: [ContentModule],
  controllers: [AboutController, AdminAboutController],
  providers: [AboutService, AdminAboutService],
})
export class AboutModule {}
