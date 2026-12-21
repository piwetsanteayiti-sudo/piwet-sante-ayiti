import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service.js';

/** Journal d'audit, disponible pour tous les modules d'administration. */
@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
