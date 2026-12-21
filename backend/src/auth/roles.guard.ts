import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY, ROLES_KEY, type AdminRole } from './roles.js';

/**
 * Guard global des rôles, exécuté après AuthGuard.
 * - Route protégée sans @Roles : 403 (refus par défaut, cahier § 17.1).
 * - Rôle absent de la liste : 403.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const admin = context.switchToHttp().getRequest<Request>().admin;
    if (!admin) throw new UnauthorizedException('Authentification requise');

    const roles = this.reflector.getAllAndOverride<AdminRole[] | undefined>(ROLES_KEY, targets);
    if (!roles || roles.length === 0 || !roles.includes(admin.role)) {
      throw new ForbiddenException('Accès refusé');
    }
    return true;
  }
}
