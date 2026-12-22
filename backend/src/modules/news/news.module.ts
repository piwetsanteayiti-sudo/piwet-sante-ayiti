import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { AdminNewsController } from './admin-news.controller.js';
import { AdminNewsService } from './admin-news.service.js';
import { NewsController } from './news.controller.js';
import { NewsService } from './news.service.js';

/** NewsModule (cahier § 14.1) : actualités publiques et administration. */
@Module({
  imports: [MediaModule],
  controllers: [NewsController, AdminNewsController],
  providers: [NewsService, AdminNewsService],
})
export class NewsModule {}
