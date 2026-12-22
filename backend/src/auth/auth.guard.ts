import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AdminProfilesService } from './admin-profiles.service.js';
import { IS_PUBLIC_KEY } from './roles.js';
import { TokenVerifierService, type VerifiedToken } from './token-verifier.service.js';

/** Message unique : ne révèle pas si le jeton, le compte ou le profil pose problème. */
const UNAUTHORIZED = 'Authentification requise';

/**
 * Guard global d'authentification : toute route est protégée sauf @Public().
 * 1. jeton Bearer présent et valide (signature, émetteur, audience, expiration) ;
 * 2. profil admin_profiles existant ET actif, relu en base à chaque requête.
 * Sinon : 401 (politique-securite.md § 2).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: TokenVerifierService,
    private readonly profiles: AdminProfilesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const token = extractBearerToken(req.headers.authorization);
    if (!token) throw new UnauthorizedException(UNAUTHORIZED);

    let verified: VerifiedToken;
    try {
      verified = await this.verifier.verify(token);
    } catch {
      throw new UnauthorizedException(UNAUTHORIZED);
    }

    const profile = await this.profiles.findByUserId(verified.userId);
    if (!profile || !profile.isActive) throw new UnauthorizedException(UNAUTHORIZED);

    req.admin = {
      profileId: profile.id,
      userId: verified.userId,
      role: profile.role,
      aal: verified.aal,
      displayName: profile.displayName,
    };
    return true;
  }
}

export function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer ([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/.exec(header);
  return match ? match[1] : null;
}
