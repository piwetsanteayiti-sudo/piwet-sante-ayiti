import { SetMetadata } from '@nestjs/common';

/** Rôles d'administration (contrainte CHECK de private.admin_profiles). */
export const ADMIN_ROLES = ['admin', 'editor', 'translator'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';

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
