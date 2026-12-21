import { Module } from '@nestjs/common';
import { ContentController } from './content.controller.js';
import { NavigationService } from './navigation.service.js';
import { SiteSettingsService } from './site-settings.service.js';

/** ContentModule (cahier § 14.1) : menus et paramètres éditoriaux. */
@Module({
  controllers: [ContentController],
  providers: [SiteSettingsService, NavigationService],
})
export class ContentModule {}
