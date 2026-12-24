import { SetMetadata } from '@nestjs/common';

/** Rôles d'administration (contrainte CHECK de private.admin_profiles). */
export const ADMIN_ROLES = ['admin', 'editor', 'translator'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';
export const MFA_OPTIONAL_KEY = 'mfaOptional';

/**
 * Route accessible sans jeton. Autorisé UNIQUEMENT sur les GET publics du
 * cahier § 16.1, GET /health, POST /contact et POST /newsletter/subscriptions
 * (CLAUDE.md règle 1).
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Rôles autorisés sur une route protégée, selon matrice-permissions.md.
 * Une route protégée sans @Roles est refusée (403) : refus par défaut.
 */
export const Roles = (...roles: [AdminRole, ...AdminRole[]]) => SetMetadata(ROLES_KEY, roles);

/** Rôles pour lesquels la double authentification (aal2) est obligatoire (décision M7, 21/12/2026). */
export const MFA_REQUIRED_ROLES: readonly AdminRole[] = ['admin'];

/**
 * Route accessible à un Administrateur dont la session n'a pas encore validé
 * la double authentification (aal1). Réservé à :
 * - GET /admin/me, qui permet au frontend de savoir qu'il doit demander le
 *   code MFA ;
 * - POST /admin/me/mfa/recovery, qui permet d'utiliser un code de secours
 *   quand le téléphone TOTP est perdu (débit limité).
 */
export const MfaOptional = () => SetMetadata(MFA_OPTIONAL_KEY, true);
