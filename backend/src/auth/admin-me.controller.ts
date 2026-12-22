import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { MFA_REQUIRED_ROLES, MfaOptional, Roles, type AdminRole } from './roles.js';
import type { AuthAssuranceLevel } from './token-verifier.service.js';

export interface AdminMe {
  id: string;
  role: AdminRole;
  displayName: string | null;
  /** Niveau de la session : aal2 = double authentification validée. */
  aal: AuthAssuranceLevel;
  /** true : ce rôle doit valider la double authentification (décision M7). */
  mfaRequired: boolean;
}

/**
 * GET /admin/me : profil de l'utilisateur connecté (matrice-permissions.md :
 * tous rôles authentifiés). Accessible avant la validation du code MFA
 * (@MfaOptional) : le frontend y lit s'il doit le demander. Ni e-mail ni
 * identifiant Supabase Auth dans la réponse.
 */
@Controller('admin/me')
export class AdminMeController {
  @Get()
  @Roles('admin', 'editor', 'translator')
  @MfaOptional()
  me(@Req() req: Request): AdminMe {
    // AuthGuard garantit la présence de req.admin sur une route protégée.
    const admin = req.admin!;
    return {
      id: admin.profileId,
      role: admin.role,
      displayName: admin.displayName ?? null,
      aal: admin.aal ?? 'aal1',
      mfaRequired: MFA_REQUIRED_ROLES.includes(admin.role),
    };
  }
}
