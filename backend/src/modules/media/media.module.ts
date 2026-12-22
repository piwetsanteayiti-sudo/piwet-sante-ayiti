import { Module } from '@nestjs/common';
import { AdminMediaController } from './admin-media.controller.js';
import { MediaStorage } from './media-storage.service.js';
import { MediaService } from './media.service.js';

/** MediaModule (cahier § 15.4) : dépôt, fiches et publication des fichiers. */
@Module({
  controllers: [AdminMediaController],
  providers: [MediaService, MediaStorage],
  exports: [MediaService],
})
export class MediaModule {}
