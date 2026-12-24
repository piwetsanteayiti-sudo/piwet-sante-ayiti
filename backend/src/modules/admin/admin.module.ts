import { Module } from '@nestjs/common';
import { AdminAuditLogsService } from './admin-audit-logs.service.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { AdminMfaController } from './admin-mfa.controller.js';
import { AdminMfaService } from './admin-mfa.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminAuditLogsController, AdminDashboardController, AdminUsersController } from './admin.controller.js';

/**
 * AdminModule (M7, cahier § 11 et § 16.2) : administration transversale —
 * tableau de bord, traductions manquantes, comptes et rôles, journal
 * d'audit, double authentification du compte connecté (codes de secours,
 * régénération de la clé TOTP). Les contenus gardent leur administration dans leur propre module.
 */
@Module({
  controllers: [AdminDashboardController, AdminUsersController, AdminAuditLogsController, AdminMfaController],
  providers: [AdminDashboardService, AdminUsersService, AdminAuditLogsService, AdminMfaService],
})
export class AdminModule {}
