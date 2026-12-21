import { Module } from '@nestjs/common';
import { AdminPagesController } from './admin-pages.controller.js';
import { AdminPagesService } from './admin-pages.service.js';
import { ContentController } from './content.controller.js';
import { NavigationService } from './navigation.service.js';
import { PagesService } from './pages.service.js';
import { SiteSettingsService } from './site-settings.service.js';

/**
 * ContentModule (cahier § 14.1) : pages génériques, menus et paramètres
 * éditoriaux. PagesService est partagé avec AboutModule.
 */
@Module({
  controllers: [ContentController, AdminPagesController],
  providers: [SiteSettingsService, NavigationService, PagesService, AdminPagesService],
  exports: [PagesService],
})
export class ContentModule {}
