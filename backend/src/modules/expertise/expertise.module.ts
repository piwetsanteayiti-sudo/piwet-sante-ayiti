import { Module } from '@nestjs/common';
import { AdminExpertiseController } from './admin-expertise.controller.js';
import { AdminExpertiseService } from './admin-expertise.service.js';
import { ExpertiseController } from './expertise.controller.js';
import { ExpertiseService } from './expertise.service.js';

/** ExpertiseModule (cahier § 14.1) : les neuf domaines d'expertise et leurs traductions. */
@Module({
  controllers: [ExpertiseController, AdminExpertiseController],
  providers: [ExpertiseService, AdminExpertiseService],
})
export class ExpertiseModule {}
