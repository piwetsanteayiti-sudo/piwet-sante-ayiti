import { Module } from '@nestjs/common';
import { AdminPartnershipAxesController, AdminPartnershipTypesController } from './admin-partnerships.controller.js';
import { AdminPartnershipsService } from './admin-partnerships.service.js';
import { PartnershipsController } from './partnerships.controller.js';
import { PartnershipsService } from './partnerships.service.js';

/** PartnershipsModule (cahier § 14.1) : types de partenaires et axes de collaboration. */
@Module({
  controllers: [PartnershipsController, AdminPartnershipTypesController, AdminPartnershipAxesController],
  providers: [PartnershipsService, AdminPartnershipsService],
})
export class PartnershipsModule {}
