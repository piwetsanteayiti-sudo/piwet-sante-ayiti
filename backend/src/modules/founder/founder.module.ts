import { Module } from '@nestjs/common';
import { AdminFounderService } from './admin-founder.service.js';
import { AdminFounderController, FounderController } from './founder.controller.js';
import { FounderService } from './founder.service.js';

/** FounderModule (cahier § 14.1) : profil, formation et biographie du fondateur. */
@Module({
  controllers: [FounderController, AdminFounderController],
  providers: [FounderService, AdminFounderService],
})
export class FounderModule {}
