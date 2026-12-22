import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AdminContext } from '../common/request-context.js';
import { IS_PUBLIC_KEY, MFA_OPTIONAL_KEY, ROLES_KEY, type AdminRole } from './roles.js';
import { RolesGuard } from './roles.guard.js';

function run(meta: { isPublic?: boolean; roles?: AdminRole[]; mfaOptional?: boolean }, admin?: AdminContext) {
  const reflector = {
    getAllAndOverride: vi.fn((key: string) =>
      key === IS_PUBLIC_KEY ? meta.isPublic : key === ROLES_KEY ? meta.roles : key === MFA_OPTIONAL_KEY ? meta.mfaOptional : undefined,
    ),
  } as unknown as Reflector;
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ admin }) }),
  } as unknown as ExecutionContext;
  return () => new RolesGuard(reflector).canActivate(context);
}

const editor: AdminContext = { profileId: 'p1', userId: 'u1', role: 'editor' };

describe('RolesGuard', () => {
  it('laisse passer une route @Public', () => {
    expect(run({ isPublic: true })()).toBe(true);
  });

  it('refuse (403) une route protégée sans @Roles : refus par défaut', () => {
    expect(run({}, editor)).toThrow(ForbiddenException);
  });

  it('refuse (403) un rôle non listé', () => {
    expect(run({ roles: ['admin'] }, editor)).toThrow(ForbiddenException);
  });

  it('accepte un rôle listé', () => {
    expect(run({ roles: ['admin', 'editor'] }, editor)()).toBe(true);
  });

  it('refuse (401) sans contexte admin', () => {
    expect(run({ roles: ['admin'] })).toThrow(UnauthorizedException);
  });

  describe('double authentification (Administrateur)', () => {
    const admin = (aal?: 'aal1' | 'aal2'): AdminContext => ({ profileId: 'p0', userId: 'u0', role: 'admin', aal });

    it('refuse (403) un Administrateur en aal1 ou sans niveau', () => {
      expect(run({ roles: ['admin'] }, admin('aal1'))).toThrow('Double authentification requise');
      expect(run({ roles: ['admin'] }, admin())).toThrow(ForbiddenException);
    });

    it('accepte un Administrateur en aal2', () => {
      expect(run({ roles: ['admin'] }, admin('aal2'))()).toBe(true);
    });

    it('accepte aal1 sur une route @MfaOptional (GET /admin/me)', () => {
      expect(run({ roles: ['admin'], mfaOptional: true }, admin('aal1'))()).toBe(true);
    });

    it('n’exige pas aal2 de l’Éditeur ni du Traducteur', () => {
      expect(run({ roles: ['editor'] }, { ...editor, aal: 'aal1' })()).toBe(true);
      expect(run({ roles: ['translator'] }, { profileId: 'p2', userId: 'u2', role: 'translator', aal: 'aal1' })()).toBe(true);
    });
  });
});
