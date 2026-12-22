import { Module } from '@nestjs/common';
import { AdminAuditLogsService } from './admin-audit-logs.service.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminAuditLogsController, AdminDashboardController, AdminUsersController } from './admin.controller.js';

/**
 * AdminModule (M7, cahier § 11 et § 16.2) : administration transversale —
 * tableau de bord, traductions manquantes, comptes et rôles, journal
 * d'audit. Les contenus gardent leur administration dans leur propre module.
 */
@Module({
  controllers: [AdminDashboardController, AdminUsersController, AdminAuditLogsController],
  providers: [AdminDashboardService, AdminUsersService, AdminAuditLogsService],
})
export class AdminModule {}
