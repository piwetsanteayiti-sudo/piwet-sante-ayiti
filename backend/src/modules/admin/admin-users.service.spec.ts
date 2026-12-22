import { ConflictException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminContext } from '../../common/request-context.js';
import type { AuditService } from '../audit/audit.service.js';
import { AdminUsersService } from './admin-users.service.js';

/**
 * Dernier Administrateur actif (matrice note 17) : par l'API, l'acteur est
 * lui-même un Administrateur actif qui ne peut pas se modifier, donc ce cas
 * n'arrive qu'en concurrence (deux Administrateurs qui se rétrogradent l'un
 * l'autre). On vérifie ici le contrôle du service et la traduction du refus
 * SQL (23514, déclencheur de 0009) en 409.
 */
const actor: AdminContext = { profileId: 'p-actor', userId: 'u-actor', role: 'admin', aal: 'aal2' };
const target = {
  id: 'p-target',
  user_id: 'u-target',
  email: 'cible@exemple.org',
  display_name: null,
  role: 'admin',
  is_active: true,
  mfa_enabled: true,
  last_sign_in_at: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  total: 1,
};

function service(options: { otherAdmins: number; updateError?: { code: string } }) {
  const updates: Record<string, unknown>[] = [];
  const chain = {
    select: () => chain,
    eq: () => chain,
    neq: () => chain,
    limit: () => chain,
    returns: () => Promise.resolve({ data: Array.from({ length: options.otherAdmins }, (_, i) => ({ id: `a${i}` })), error: null }),
    update: (values: Record<string, unknown>) => {
      updates.push(values);
      return { eq: () => Promise.resolve({ error: options.updateError ?? null }) };
    },
  };
  const supabase = {
    schema: () => ({
      from: () => chain,
      rpc: () => Promise.resolve({ data: [target], error: null }),
    }),
    auth: { admin: { updateUserById: vi.fn().mockResolvedValue({ data: {}, error: null }) } },
  } as unknown as SupabaseClient;
  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;
  const config = { getOrThrow: () => 'http://localhost:5173' } as unknown as ConfigService;
  return { users: new AdminUsersService(supabase, audit, config), updates, record };
}

describe('AdminUsersService : dernier Administrateur actif', () => {
  it.each([{ role: 'editor' as const }, { isActive: false }])('refuse (409) %j sans autre Administrateur actif, sans rien écrire', async (dto) => {
    const { users, updates, record } = service({ otherAdmins: 0 });
    await expect(users.update(actor, target.id, dto)).rejects.toBeInstanceOf(ConflictException);
    expect(updates).toEqual([]);
    expect(record).not.toHaveBeenCalled();
  });

  it('traduit le refus SQL concurrent (23514) en 409', async () => {
    const { users, record } = service({ otherAdmins: 1, updateError: { code: '23514' } });
    await expect(users.update(actor, target.id, { role: 'editor' })).rejects.toThrow('Au moins un administrateur actif est requis');
    expect(record).not.toHaveBeenCalled();
  });

  it('accepte quand un autre Administrateur actif demeure', async () => {
    const { users, updates } = service({ otherAdmins: 1 });
    await users.update(actor, target.id, { role: 'editor' });
    expect(updates).toEqual([{ role: 'editor' }]);
  });
});
