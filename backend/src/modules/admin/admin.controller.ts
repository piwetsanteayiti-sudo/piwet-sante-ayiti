import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { IdParamDto } from '../../common/dto/params.dto.js';
import { AdminAuditLogsService } from './admin-audit-logs.service.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { USER_INVITE_THROTTLE } from './admin.constants.js';
import {
  AuditLogsQueryDto,
  InviteUserDto,
  TranslationGapsQueryDto,
  UpdateUserDto,
  UsersQueryDto,
} from './dto/admin.dto.js';

/**
 * GET /admin/dashboard (§ 11.1) : tous les rôles d'administration ; les
 * compteurs des messages de contact ne sont renvoyés qu'à l'Administrateur.
 * GET /admin/translations : traductions manquantes (T E A).
 */
@Controller('admin')
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  @Get('dashboard')
  @Roles('translator', 'editor', 'admin')
  summary(@Req() req: Request) {
    return this.dashboard.summary(req.admin!);
  }

  @Get('translations')
  @Roles('translator', 'editor', 'admin')
  translations(@Query() query: TranslationGapsQueryDto) {
    return this.dashboard.translationGaps(query.page ?? 1, query.limit ?? 20, query.resource);
  }
}

/**
 * /admin/users (matrice « Utilisateurs / rôles ») : Administrateur seulement.
 * Pas de suppression (note 19) : désactiver avec PATCH { isActive: false }.
 */
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @Roles('admin')
  list(@Req() req: Request, @Query() query: UsersQueryDto) {
    return this.users.list(req.admin!, query.page ?? 1, query.limit ?? 20, query.q);
  }

  @Get(':id')
  @Roles('admin')
  get(@Req() req: Request, @Param() params: IdParamDto) {
    return this.users.get(req.admin!, params.id);
  }

  @Post()
  @Roles('admin')
  @Throttle({ default: USER_INVITE_THROTTLE })
  invite(@Req() req: Request, @Body() dto: InviteUserDto) {
    return this.users.invite(req.admin!, dto);
  }

  @Patch(':id')
  @Roles('admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdateUserDto) {
    return this.users.update(req.admin!, params.id, dto);
  }
}

/** /admin/audit-logs : lecture seule, Administrateur (matrice notes 20 et 21). */
@Controller('admin/audit-logs')
export class AdminAuditLogsController {
  constructor(private readonly logs: AdminAuditLogsService) {}

  @Get()
  @Roles('admin')
  list(@Query() query: AuditLogsQueryDto) {
    return this.logs.list(query);
  }
}
