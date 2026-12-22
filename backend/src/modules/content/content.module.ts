import { Module } from '@nestjs/common';
import { AdminNavigationController } from './admin-navigation.controller.js';
import { AdminNavigationService } from './admin-navigation.service.js';
import { AdminPagesController } from './admin-pages.controller.js';
import { AdminPagesService } from './admin-pages.service.js';
import { AdminSettingsController } from './admin-settings.controller.js';
import { AdminSettingsService } from './admin-settings.service.js';
import { ContentController } from './content.controller.js';
import { NavigationService } from './navigation.service.js';
import { PagesService } from './pages.service.js';
import { SiteSettingsService } from './site-settings.service.js';

/**
 * ContentModule (cahier § 14.1) : pages génériques, menus et paramètres
 * éditoriaux, et leur administration (/admin/pages, /admin/navigation,
 * /admin/settings). PagesService est partagé avec AboutModule.
 */
@Module({
  controllers: [ContentController, AdminPagesController, AdminNavigationController, AdminSettingsController],
  providers: [
    SiteSettingsService,
    NavigationService,
    PagesService,
    AdminPagesService,
    AdminNavigationService,
    AdminSettingsService,
  ],
  exports: [PagesService],
})
export class ContentModule {}
