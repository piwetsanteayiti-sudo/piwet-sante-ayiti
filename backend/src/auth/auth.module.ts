import { Module } from '@nestjs/common';
import { AdminMeController } from './admin-me.controller.js';
import { AdminProfilesService } from './admin-profiles.service.js';
import { AuthGuard } from './auth.guard.js';
import { RolesGuard } from './roles.guard.js';
import { jwtKeyResolverProvider, TokenVerifierService } from './token-verifier.service.js';

/**
 * Les guards sont enregistrés comme APP_GUARD dans AppModule, dans l'ordre :
 * limitation de débit → authentification → rôles.
 */
@Module({
  controllers: [AdminMeController],
  providers: [
    jwtKeyResolverProvider,
    TokenVerifierService,
    AdminProfilesService,
    AuthGuard,
    RolesGuard,
  ],
  exports: [AuthGuard, RolesGuard],
})
export class AuthModule {}
