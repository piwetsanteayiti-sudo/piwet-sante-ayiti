import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AdminProfilesService } from './admin-profiles.service.js';
import { AuthGuard, extractBearerToken } from './auth.guard.js';
import type { TokenVerifierService, VerifiedToken } from './token-verifier.service.js';

const TOKEN = 'aaa.bbb.ccc';
const USER_ID = '11111111-1111-4111-8111-111111111111';

function contextFor(headers: Record<string, string>, isPublic = false) {
  const req: Record<string, unknown> = { headers };
  const reflector = { getAllAndOverride: vi.fn().mockReturnValue(isPublic) };
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { req, reflector: reflector as unknown as Reflector, context };
}

function guardWith(
  reflector: Reflector,
  verify: () => Promise<VerifiedToken>,
  profile: Awaited<ReturnType<AdminProfilesService['findByUserId']>>,
) {
  const verifyMock = vi.fn(verify);
  const findByUserId = vi.fn().mockResolvedValue(profile);
  const verifier = { verify: verifyMock } as unknown as TokenVerifierService;
  const profiles = { findByUserId } as unknown as AdminProfilesService;
  return { guard: new AuthGuard(reflector, verifier, profiles), verifyMock, findByUserId };
}

describe('extractBearerToken', () => {
  it.each([
    [undefined, null],
    ['', null],
    ['Basic abc', null],
    ['Bearer', null],
    ['Bearer pas-un-jwt', null],
    [`bearer ${TOKEN}`, null],
    [`Bearer ${TOKEN}`, TOKEN],
  ])('%s → %s', (header, expected) => {
    expect(extractBearerToken(header)).toBe(expected);
  });
});

describe('AuthGuard', () => {
  it('laisse passer une route @Public sans vérifier de jeton', async () => {
    const { reflector, context } = contextFor({}, true);
    const { guard, verifyMock } = guardWith(reflector, async () => ({ userId: USER_ID, aal: 'aal1' as const }), null);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it('refuse (401) sans en-tête Authorization', async () => {
    const { reflector, context } = contextFor({});
    const { guard } = guardWith(reflector, async () => ({ userId: USER_ID, aal: 'aal1' as const }), null);
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refuse (401) un jeton invalide', async () => {
    const { reflector, context } = contextFor({ authorization: `Bearer ${TOKEN}` });
    const { guard } = guardWith(
      reflector,
      () => Promise.reject(new Error('signature invalide')),
      null,
    );
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refuse (401) un compte sans profil d’administration', async () => {
    const { reflector, context } = contextFor({ authorization: `Bearer ${TOKEN}` });
    const { guard } = guardWith(reflector, async () => ({ userId: USER_ID, aal: 'aal1' as const }), null);
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refuse (401) un profil inactif', async () => {
    const { reflector, context } = contextFor({ authorization: `Bearer ${TOKEN}` });
    const { guard } = guardWith(reflector, async () => ({ userId: USER_ID, aal: 'aal1' as const }), {
      id: 'p1',
      role: 'admin',
      isActive: false,
      displayName: null,
    });
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attache le contexte admin lu en base pour un profil actif', async () => {
    const { req, reflector, context } = contextFor({ authorization: `Bearer ${TOKEN}` });
    const { guard, findByUserId } = guardWith(reflector, async () => ({ userId: USER_ID, aal: 'aal1' as const }), {
      id: 'p1',
      role: 'editor',
      isActive: true,
      displayName: null,
    });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(findByUserId).toHaveBeenCalledWith(USER_ID);
    expect(req.admin).toEqual({ profileId: 'p1', userId: USER_ID, role: 'editor', aal: 'aal1', displayName: null });
  });
});
