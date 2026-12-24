import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { hashRecoveryCode } from '../src/modules/admin/admin-mfa.service.js';
import type { FakeAuthAdmin } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Double authentification du compte connecté (M7, « Mon compte ») :
 * état, codes de secours (0017), utilisation d'un code (téléphone perdu) et
 * régénération de la clé TOTP. La matrice des droits de ces routes est dans
 * admin.e2e-spec.ts ; ici : comportement, refus et journal d'audit.
 */

const USERS = {
  admin: '00000000-0000-4000-8000-00000000000a',
  editor: '00000000-0000-4000-8000-00000000000e',
  inactive: '00000000-0000-4000-8000-000000000001',
};
const P = {
  admin: '10000000-0000-4000-8000-00000000000a',
  editor: '10000000-0000-4000-8000-00000000000e',
  inactive: '10000000-0000-4000-8000-000000000001',
};
const FACTOR = {
  old: '30000000-0000-4000-8000-000000000001',
  fresh: '30000000-0000-4000-8000-000000000002',
  pending: '30000000-0000-4000-8000-000000000003',
};
const OLD = '2026-01-10T09:00:00.000Z';
const CODE_PATTERN = /^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/;

const profile = (id: string, user_id: string, role: string, is_active = true): Row => ({
  id,
  user_id,
  role,
  is_active,
  display_name: null,
  created_at: OLD,
  updated_at: OLD,
});

const byText = (a: unknown, b: unknown) => String(a).localeCompare(String(b));

const totp = (id: string, status = 'verified', created_at = OLD) => ({ id, factor_type: 'totp', status, created_at });

describe('Double authentification du compte connecté (e2e)', () => {
  let app: INestApplication<App>;
  let token: (sub: string, claims?: { aal?: 'aal1' | 'aal2' }) => Promise<string>;
  let resetThrottle: () => void;
  let authAdmin: FakeAuthAdmin;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const as = async (user: keyof typeof USERS, aal: 'aal1' | 'aal2' = 'aal2') => `Bearer ${await token(USERS[user], { aal })}`;
  const codes = () => db.rows('mfa_recovery_codes');
  const audit = () => db.rows('audit_logs').map((a) => [a.action, a.resource, a.resource_id, a.metadata]);

  /** Génère un lot pour l'Administrateur et renvoie les codes en clair. */
  const generate = async (): Promise<string[]> => {
    const res = await http().post('/api/v1/admin/me/mfa/recovery-codes').set('Authorization', await as('admin')).expect(201);
    return res.body.codes as string[];
  };

  beforeAll(async () => {
    ({ app, token, resetThrottle, authAdmin } = await createTestApp((query) => db.resolve(query)));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    db = new MemoryDb({
      admin_profiles: [
        profile(P.admin, USERS.admin, 'admin'),
        profile(P.editor, USERS.editor, 'editor'),
        profile(P.inactive, USERS.inactive, 'editor', false),
      ],
      audit_logs: [],
    });
    resetThrottle();
    authAdmin.factors.clear();
    authAdmin.factors.set(USERS.admin, [totp(FACTOR.old)]);
    authAdmin.deletedFactors.length = 0;
    authAdmin.failNext.clear();
  });

  describe('GET /admin/me/mfa', () => {
    it('état : clé active et codes restants, sans code ni empreinte', async () => {
      await generate();
      const res = await http().get('/api/v1/admin/me/mfa').set('Authorization', await as('admin')).expect(200);
      expect(res.body).toEqual({
        totp: { enabled: true, enrolledAt: OLD },
        recoveryCodes: { remaining: 10, generatedAt: expect.any(String) },
      });
      expect(JSON.stringify(res.body)).not.toMatch(/hash|[0-9a-f]{64}/);
    });

    it('Éditeur sans double authentification : rien d’activé', async () => {
      const res = await http().get('/api/v1/admin/me/mfa').set('Authorization', await as('editor', 'aal1')).expect(200);
      expect(res.body).toEqual({ totp: { enabled: false, enrolledAt: null }, recoveryCodes: { remaining: 0, generatedAt: null } });
    });

    it('401 sans jeton et pour un compte inactif', async () => {
      await http().get('/api/v1/admin/me/mfa').expect(401);
      await http().get('/api/v1/admin/me/mfa').set('Authorization', await as('inactive')).expect(401);
    });
  });

  describe('POST /admin/me/mfa/recovery-codes', () => {
    it('10 codes lisibles montrés une fois ; seules leurs empreintes SHA-256 sont stockées ; audit sans code', async () => {
      const list = await generate();
      expect(list).toHaveLength(10);
      expect(new Set(list).size).toBe(10);
      for (const code of list) expect(code).toMatch(CODE_PATTERN);
      expect(codes()).toHaveLength(10);
      for (const row of codes()) {
        expect(row.profile_id).toBe(P.admin);
        expect(row.code_hash).toMatch(/^[0-9a-f]{64}$/);
        expect(row.used_at ?? null).toBeNull();
      }
      expect(codes().map((r) => r.code_hash).sort(byText)).toEqual(list.map(hashRecoveryCode).sort(byText));
      expect(JSON.stringify(db.tables)).not.toContain(list[0]);
      expect(audit()).toEqual([['mfa.recovery_codes.generate', 'admin_profiles', P.admin, { count: 10 }]]);
    });

    it('une nouvelle génération remplace tout le lot précédent', async () => {
      const first = await generate();
      const second = await generate();
      expect(codes()).toHaveLength(10);
      expect(codes().map((r) => r.code_hash).sort(byText)).toEqual(second.map(hashRecoveryCode).sort(byText));
      expect(codes().some((r) => r.code_hash === hashRecoveryCode(first[0]))).toBe(false);
    });

    it('si l’enregistrement échoue, l’ancien lot reste valable (500 générique)', async () => {
      await generate();
      const before = codes().map((r) => r.code_hash);
      db.failNext.add('mfa_recovery_codes');
      const res = await http().post('/api/v1/admin/me/mfa/recovery-codes').set('Authorization', await as('admin')).expect(500);
      expect(res.body.message).not.toMatch(/relation|secret/);
      expect(codes().map((r) => r.code_hash)).toEqual(before);
    });

    it('403 sans session aal2 ; 409 sans clé TOTP active', async () => {
      const aal1 = await http().post('/api/v1/admin/me/mfa/recovery-codes').set('Authorization', await as('admin', 'aal1')).expect(403);
      expect(aal1.body.message).toBe('Double authentification requise');
      const editor = await http().post('/api/v1/admin/me/mfa/recovery-codes').set('Authorization', await as('editor', 'aal1')).expect(403);
      expect(editor.body.message).toBe('Double authentification requise');
      authAdmin.factors.set(USERS.editor, [totp(FACTOR.pending, 'unverified')]);
      await http().post('/api/v1/admin/me/mfa/recovery-codes').set('Authorization', await as('editor')).expect(409);
      expect(codes()).toHaveLength(0);
    });
  });

  describe('POST /admin/me/mfa/recovery (téléphone perdu)', () => {
    it('session aal1 : un code valide retire les clés TOTP, ne sert qu’une fois, et est journalisé', async () => {
      const list = await generate();
      authAdmin.factors.set(USERS.admin, [totp(FACTOR.old), totp(FACTOR.pending, 'unverified')]);
      const auth = await as('admin', 'aal1');

      const res = await http()
        .post('/api/v1/admin/me/mfa/recovery')
        .set('Authorization', auth)
        .send({ code: list[3].toLowerCase().replace(/-/g, ' ') })
        .expect(200);
      expect(res.body).toEqual({ remaining: 9 });
      expect(authAdmin.factors.get(USERS.admin)).toEqual([]);
      expect(authAdmin.deletedFactors.map((f) => f.id).sort(byText)).toEqual([FACTOR.old, FACTOR.pending].sort(byText));
      expect(codes().filter((r) => r.used_at)).toHaveLength(1);
      expect(audit().at(-1)).toEqual(['mfa.recovery_code.use', 'admin_profiles', P.admin, { count: 9 }]);
      expect(JSON.stringify(audit())).not.toContain(list[3]);

      const again = await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', auth).send({ code: list[3] }).expect(400);
      expect(again.body.message).toBe('Code de secours invalide ou déjà utilisé');
    });

    it('code inconnu, ou code d’un autre compte : 400, rien n’est retiré', async () => {
      const list = await generate();
      await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', await as('admin', 'aal1')).send({ code: 'AAAA-BBBB-CCCC-DDDD' }).expect(400);
      await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', await as('editor', 'aal1')).send({ code: list[0] }).expect(400);
      expect(authAdmin.deletedFactors).toEqual([]);
      expect(codes().filter((r) => r.used_at)).toHaveLength(0);
    });

    it('si le retrait de la clé échoue, le code reste utilisable (500)', async () => {
      const list = await generate();
      authAdmin.failNext.add('deleteFactor');
      await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', await as('admin', 'aal1')).send({ code: list[0] }).expect(500);
      expect(codes().filter((r) => r.used_at)).toHaveLength(0);
      await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', await as('admin', 'aal1')).send({ code: list[0] }).expect(200);
    });

    it('DTO : code mal formé ou champ en trop → 400 ; sans jeton ou compte inactif → 401', async () => {
      const auth = await as('admin', 'aal1');
      for (const body of [{}, { code: 'court' }, { code: 'ABCD-EFGH-JKMN-PQRS-TUVW' }, { code: 123 }, { code: 'ABCD-EFGH-JKMN-PQRS', userId: USERS.editor }]) {
        await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', auth).send(body).expect(400);
      }
      resetThrottle(); // la limite de débit passe avant l'authentification
      await http().post('/api/v1/admin/me/mfa/recovery').send({ code: 'ABCD-EFGH-JKMN-PQRS' }).expect(401);
      await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', await as('inactive')).send({ code: 'ABCD-EFGH-JKMN-PQRS' }).expect(401);
    });

    it('débit limité : 5 essais par quart d’heure, puis 429', async () => {
      const auth = await as('admin', 'aal1');
      for (let i = 0; i < 5; i++) {
        await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', auth).send({ code: 'AAAA-BBBB-CCCC-DDDD' }).expect(400);
      }
      await http().post('/api/v1/admin/me/mfa/recovery').set('Authorization', auth).send({ code: 'AAAA-BBBB-CCCC-DDDD' }).expect(429);
    });
  });

  describe('POST /admin/me/mfa/totp/rotate (régénération de la clé)', () => {
    it('garde la nouvelle clé vérifiée, retire les autres, journalise', async () => {
      authAdmin.factors.set(USERS.admin, [totp(FACTOR.old), totp(FACTOR.fresh, 'verified', '2026-12-24T10:00:00.000Z')]);
      const res = await http()
        .post('/api/v1/admin/me/mfa/totp/rotate')
        .set('Authorization', await as('admin'))
        .send({ factorId: FACTOR.fresh })
        .expect(200);
      expect(res.body.totp).toEqual({ enabled: true, enrolledAt: '2026-12-24T10:00:00.000Z' });
      expect(authAdmin.factors.get(USERS.admin)!.map((f) => f.id)).toEqual([FACTOR.fresh]);
      expect(audit()).toEqual([['mfa.totp.rotate', 'admin_profiles', P.admin, { count: 1 }]]);
    });

    it('clé inconnue, non vérifiée ou d’un autre compte : 400, rien n’est retiré', async () => {
      authAdmin.factors.set(USERS.admin, [totp(FACTOR.old), totp(FACTOR.pending, 'unverified')]);
      authAdmin.factors.set(USERS.editor, [totp(FACTOR.fresh)]);
      const auth = await as('admin');
      for (const factorId of [FACTOR.pending, FACTOR.fresh, '99999999-0000-4000-8000-000000000000']) {
        const res = await http().post('/api/v1/admin/me/mfa/totp/rotate').set('Authorization', auth).send({ factorId }).expect(400);
        expect(res.body.message).toBe('Clé de double authentification introuvable');
      }
      expect(authAdmin.deletedFactors).toEqual([]);
    });

    it('403 sans session aal2 ; DTO : identifiant invalide ou champ en trop → 400', async () => {
      await http().post('/api/v1/admin/me/mfa/totp/rotate').set('Authorization', await as('admin', 'aal1')).send({ factorId: FACTOR.old }).expect(403);
      const auth = await as('admin');
      for (const body of [{}, { factorId: 'abc' }, { factorId: FACTOR.old, userId: USERS.editor }]) {
        await http().post('/api/v1/admin/me/mfa/totp/rotate').set('Authorization', auth).send(body).expect(400);
      }
      expect(authAdmin.deletedFactors).toEqual([]);
    });
  });
});
