import { Module } from '@nestjs/common';
import { AdminServicesController } from './admin-services.controller.js';
import { AdminServicesService } from './admin-services.service.js';
import { ServicesController } from './services.controller.js';
import { ServicesService } from './services.service.js';

/** ServicesModule (cahier § 14.1) : les huit services institutionnels et leurs traductions. */
@Module({
  controllers: [ServicesController, AdminServicesController],
  providers: [ServicesService, AdminServicesService],
})
export class ServicesModule {}
