import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

/** Résolveur des clés publiques de vérification (JWKS du projet Supabase). */
export const JWT_KEY_RESOLVER = Symbol('JWT_KEY_RESOLVER');

export const jwtKeyResolverProvider = {
  provide: JWT_KEY_RESOLVER,
  inject: [ConfigService],
  useFactory: (config: ConfigService): JWTVerifyGetKey =>
    createRemoteJWKSet(
      new URL('/auth/v1/.well-known/jwks.json', config.getOrThrow<string>('SUPABASE_URL')),
    ),
};

/** Niveau d'assurance de la session Supabase : aal2 = MFA validé. */
export type AuthAssuranceLevel = 'aal1' | 'aal2';

export interface VerifiedToken {
  userId: string;
  aal: AuthAssuranceLevel;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Vérifie un jeton d'accès Supabase : signature (clés asymétriques du projet),
 * émetteur, audience, expiration. Ne renvoie que l'identifiant de
 * l'utilisateur : le rôle n'est JAMAIS lu dans le jeton (CLAUDE.md règle 1).
 */
@Injectable()
export class TokenVerifierService {
  private readonly issuer: string;

  constructor(
    @Inject(JWT_KEY_RESOLVER) private readonly keys: JWTVerifyGetKey,
    config: ConfigService,
  ) {
    this.issuer = new URL('/auth/v1', config.getOrThrow<string>('SUPABASE_URL')).toString();
  }

  /** @returns l'identifiant (sub) de l'utilisateur ; lève une erreur sinon. */
  async verify(token: string): Promise<VerifiedToken> {
    const { payload } = await jwtVerify(token, this.keys, {
      issuer: this.issuer,
      audience: 'authenticated',
      algorithms: ['ES256', 'RS256'],
      requiredClaims: ['sub', 'exp'],
    });
    if (typeof payload.sub !== 'string' || !UUID_PATTERN.test(payload.sub)) {
      throw new Error('Identifiant utilisateur absent ou invalide');
    }
    // Revendication « aal » de Supabase Auth : toute autre valeur vaut aal1.
    return { userId: payload.sub, aal: payload.aal === 'aal2' ? 'aal2' : 'aal1' };
  }
}
