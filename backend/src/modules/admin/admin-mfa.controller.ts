import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { MfaOptional, Roles } from '../../auth/roles.js';
import { MFA_CODES_THROTTLE, MFA_RECOVERY_THROTTLE } from './admin.constants.js';
import { AdminMfaService, type MfaStatus } from './admin-mfa.service.js';
import { RecoveryCodeDto, RotateTotpDto } from './dto/admin-mfa.dto.js';

/**
 * /admin/me/mfa : double authentification du compte connecté, pour tous les
 * rôles et seulement sur son propre compte (matrice « Mon compte »). Aucun
 * identifiant de compte n'est accepté : le compte est celui du jeton.
 * - GET : état (clé TOTP active, codes de secours restants) ;
 * - POST recovery-codes : nouveau lot de 10 codes (session aal2) ;
 * - POST recovery : téléphone perdu, un code retire la clé TOTP (aal1
 *   accepté, @MfaOptional ; débit limité) ;
 * - POST totp/rotate : nouvelle clé TOTP vérifiée, les autres sont retirées
 *   (session aal2).
 */
@Controller('admin/me/mfa')
export class AdminMfaController {
  constructor(private readonly mfa: AdminMfaService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  status(@Req() req: Request): Promise<MfaStatus> {
    return this.mfa.status(req.admin!);
  }

  @Post('recovery-codes')
  @Roles('translator', 'editor', 'admin')
  @Throttle({ default: MFA_CODES_THROTTLE })
  generate(@Req() req: Request) {
    return this.mfa.generate(req.admin!);
  }

  @Post('recovery')
  @HttpCode(200)
  @Roles('translator', 'editor', 'admin')
  @MfaOptional()
  @Throttle({ default: MFA_RECOVERY_THROTTLE })
  recover(@Req() req: Request, @Body() dto: RecoveryCodeDto) {
    return this.mfa.recover(req.admin!, dto.code);
  }

  @Post('totp/rotate')
  @HttpCode(200)
  @Roles('translator', 'editor', 'admin')
  @Throttle({ default: MFA_CODES_THROTTLE })
  rotate(@Req() req: Request, @Body() dto: RotateTotpDto): Promise<MfaStatus> {
    return this.mfa.rotateTotp(req.admin!, dto.factorId);
  }
}
