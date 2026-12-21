import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AdminContext } from '../common/request-context.js';
import { IS_PUBLIC_KEY, ROLES_KEY, type AdminRole } from './roles.js';
import { RolesGuard } from './roles.guard.js';

function run(meta: { isPublic?: boolean; roles?: AdminRole[] }, admin?: AdminContext) {
  const reflector = {
    getAllAndOverride: vi.fn((key: string) =>
      key === IS_PUBLIC_KEY ? meta.isPublic : key === ROLES_KEY ? meta.roles : undefined,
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
});
