import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from './roles.js';

/**
 * GET /admin/me : profil de l'utilisateur connecté (matrice-permissions.md :
 * tous rôles authentifiés). Seuls l'identifiant du profil et le rôle sont
 * renvoyés. Sert au frontend admin (M7) et aux tests d'accès.
 */
@Controller('admin/me')
export class AdminMeController {
  @Get()
  @Roles('admin', 'editor', 'translator')
  me(@Req() req: Request): { id: string; role: string } {
    // AuthGuard garantit la présence de req.admin sur une route protégée.
    const admin = req.admin!;
    return { id: admin.profileId, role: admin.role };
  }
}
