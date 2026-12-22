import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY, MFA_OPTIONAL_KEY, MFA_REQUIRED_ROLES, ROLES_KEY, type AdminRole } from './roles.js';

/**
 * Guard global des rôles, exécuté après AuthGuard.
 * - Route protégée sans @Roles : 403 (refus par défaut, cahier § 17.1).
 * - Rôle absent de la liste : 403.
 * - Administrateur sans double authentification validée (jeton aal1) : 403,
 *   sauf sur une route @MfaOptional (GET /admin/me).
 */
/** Message du refus pour MFA manquant : le frontend affiche alors l'étape du code. */
export const MFA_REQUIRED_MESSAGE = 'Double authentification requise';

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
    if (
      MFA_REQUIRED_ROLES.includes(admin.role) &&
      admin.aal !== 'aal2' &&
      !this.reflector.getAllAndOverride<boolean>(MFA_OPTIONAL_KEY, targets)
    ) {
      throw new ForbiddenException(MFA_REQUIRED_MESSAGE);
    }
    return true;
  }
}
