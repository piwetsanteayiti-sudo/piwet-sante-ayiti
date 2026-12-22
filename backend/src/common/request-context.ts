import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AdminRole } from '../auth/roles.js';
import type { AuthAssuranceLevel } from '../auth/token-verifier.service.js';

/** Contexte de l'utilisateur d'administration, lu en base à chaque requête. */
export interface AdminContext {
  profileId: string;
  userId: string;
  role: AdminRole;
  /** Niveau d'assurance du jeton (aal2 = MFA validé), fixé par AuthGuard. */
  aal?: AuthAssuranceLevel;
  displayName?: string | null;
}

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
    admin?: AdminContext;
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Attribue un identifiant à chaque requête (en-tête X-Request-Id).
 * Un identifiant fourni par le client n'est repris que s'il a la forme d'un
 * UUID, pour ne pas injecter de texte arbitraire dans les journaux.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && UUID_PATTERN.test(incoming) ? incoming : randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
