import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M8 : administration de l'infolettre (/admin/newsletter,
 * Administrateur seul). Tourne avec l'infolettre désactivée (valeur par
 * défaut) : les inscriptions existantes restent gérables.
 */

const USERS = {
  admin: '00000000-0000-4000-8000-00000000000a',
  editor: '00000000-0000-4000-8000-00000000000e',
  translator: '00000000-0000-4000-8000-00000000000f',
  inactive: '00000000-0000-4000-8000-000000000001',
};
const ID = {
  confirmed: '70000000-0000-4000-8000-000000000001',
  pending: '70000000-0000-4000-8000-000000000002',
  unsubscribed: '70000000-0000-4000-8000-000000000003',
  formula: '70000000-0000-4000-8000-000000000004',
};
const UNKNOWN = '99999999-0000-4000-8000-000000000000';
const HASH = (c: string) => c.repeat(64);

const subscriber = (id: string, email: string, status: string, extra: Row = {}): Row => ({
  id,
  email,
  locale: 'fr',
  status,
  consent_version: 'v1',
  consent_at: '2026-12-01T10:00:00.000Z',
  confirm_token_hash: status === 'pending' ? HASH('a') : null,
  confirm_expires_at: status === 'pending' ? '2999-01-01T00:00:00.000Z' : null,
  unsubscribe_token_hash: HASH(id.slice(-1)),
  confirmation_sent_at: '2026-12-01T10:00:00.000Z',
  confirmed_at: status === 'confirmed' ? '2026-12-02T10:00:00.000Z' : null,
  unsubscribed_at: status === 'unsubscribed' ? '2026-12-03T10:00:00.000Z' : null,
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  ...extra,
});

function seed(): Record<string, Row[]> {
  return {
    admin_profiles: [
      { id: 'p-admin', user_id: USERS.admin, role: 'admin', is_active: true },
      { id: 'p-editor', user_id: USERS.editor, role: 'editor', is_active: true },
      { id: 'p-translator', user_id: USERS.translator, role: 'translator', is_active: true },
      { id: 'p-inactive', user_id: USERS.inactive, role: 'admin', is_active: false },
    ],
    audit_logs: [],
    newsletter_subscribers: [
      subscriber(ID.confirmed, 'marie@exemple.org', 'confirmed', { locale: 'ht', created_at: '2026-12-04T10:00:00.000Z' }),
      subscriber(ID.pending, 'jean_paul@exemple.org', 'pending', { created_at: '2026-12-03T10:00:00.000Z' }),
      subscriber(ID.unsubscribed, 'ancien@exemple.org', 'unsubscribed', { created_at: '2026-12-02T10:00:00.000Z' }),
      subscriber(ID.formula, '=cmd|calc@exemple.org', 'confirmed', { locale: 'en', confirmed_at: '2026-12-05T10:00:00.000Z' }),
    ],
  };
}

describe('Module M8 — Administration de l’infolettre (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let token: (sub: string) => Promise<string>;
  let resetThrottle: () => void;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const as = async (user: keyof typeof USERS) => `Bearer ${await token(USERS[user])}`;
  const adm = '/api/v1/admin/newsletter';
  const row = (id: string) => db.rows('newsletter_subscribers').find((r) => r.id === id);
  const audits = () => db.rows('audit_logs');

  beforeAll(async () => {
    ({ app, queries, token, resetThrottle } = await createTestApp((query) => db.resolve(query)));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    db = new MemoryDb(seed());
    queries.length = 0;
    resetThrottle();
  });

  describe('contrôle d’accès (Administrateur seul)', () => {
    const routes = (): [string, string][] => [
      ['get', adm],
      ['get', `${adm}/export`],
      ['post', `${adm}/${ID.confirmed}/unsubscribe`],
      ['delete', `${adm}/${ID.confirmed}`],
    ];

    const call = (method: string, path: string) =>
      (http() as unknown as Record<string, (p: string) => request.Test>)[method](path);

    it('sans jeton : 401 sur chaque route', async () => {
      for (const [method, path] of routes()) await call(method, path).expect(401);
    });

    it('compte inactif : 401 ; Éditeur et Traducteur : 403 ; rien n’est modifié ni audité', async () => {
      for (const [method, path] of routes()) {
        await call(method, path).set('Authorization', await as('inactive')).expect(401);
        await call(method, path).set('Authorization', await as('editor')).expect(403);
        await call(method, path).set('Authorization', await as('translator')).expect(403);
      }
      expect(row(ID.confirmed)!.status).toBe('confirmed');
      expect(audits()).toEqual([]);
    });
  });

  describe('GET /admin/newsletter', () => {
    it('liste du plus récent au plus ancien, colonnes explicites sans empreinte de jeton, compteurs par statut', async () => {
      const res = await http().get(adm).set('Authorization', await as('admin')).expect(200);
      expect(res.body.data.map((s: Row) => s.id)).toEqual([ID.confirmed, ID.pending, ID.unsubscribed, ID.formula]);
      expect(res.body.data[0]).toEqual({
        id: ID.confirmed,
        email: 'marie@exemple.org',
        locale: 'ht',
        status: 'confirmed',
        consentVersion: 'v1',
        consentAt: '2026-12-01T10:00:00.000Z',
        confirmedAt: '2026-12-02T10:00:00.000Z',
        unsubscribedAt: null,
        createdAt: '2026-12-04T10:00:00.000Z',
      });
      expect(res.body.counts).toEqual({ pending: 1, confirmed: 2, unsubscribed: 1 });
      expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 4, totalPages: 1 });
      expect(JSON.stringify(res.body)).not.toMatch(/token|hash|aaaa/);
      const list = queries.find((q) => q.table === 'newsletter_subscribers' && q.op === 'select')!;
      expect(list.schema).toBe('private');
      expect(list.columns).not.toMatch(/\*|token/);
    });

    it('filtre par statut et recherche dans l’adresse (jokers saisis cherchés tels quels)', async () => {
      const pending = await http().get(`${adm}?status=pending`).set('Authorization', await as('admin')).expect(200);
      expect(pending.body.data.map((s: Row) => s.id)).toEqual([ID.pending]);
      const search = await http().get(`${adm}?q=MARIE`).set('Authorization', await as('admin')).expect(200);
      expect(search.body.data.map((s: Row) => s.id)).toEqual([ID.confirmed]);
      const underscore = await http().get(`${adm}?q=_`).set('Authorization', await as('admin')).expect(200);
      expect(underscore.body.data.map((s: Row) => s.id)).toEqual([ID.pending]);
      const percent = await http().get(`${adm}?q=%25`).set('Authorization', await as('admin')).expect(200);
      expect(percent.body.data).toEqual([]);
    });

    it.each([
      ['limit au-delà de 50', '?limit=51'],
      ['statut inconnu', '?status=deleted'],
      ['recherche trop longue', `?q=${'x'.repeat(101)}`],
      ['paramètre inconnu', '?email=marie@exemple.org'],
    ])('refuse : %s (400)', async (_label, query) => {
      await http().get(`${adm}${query}`).set('Authorization', await as('admin')).expect(400);
    });
  });

  describe('POST /admin/newsletter/:id/unsubscribe et DELETE /admin/newsletter/:id', () => {
    it('désabonne, efface le jeton de confirmation et audite sans l’adresse', async () => {
      const res = await http().post(`${adm}/${ID.pending}/unsubscribe`).set('Authorization', await as('admin')).expect(200);
      expect(res.body).toMatchObject({ id: ID.pending, status: 'unsubscribed' });
      expect(row(ID.pending)).toMatchObject({ status: 'unsubscribed', confirm_token_hash: null, confirm_expires_at: null });
      expect(audits()).toHaveLength(1);
      expect(audits()[0]).toMatchObject({
        action: 'newsletter_subscriber.unsubscribe',
        resource: 'newsletter_subscriber',
        resource_id: ID.pending,
        metadata: { from: 'pending' },
      });
      expect(JSON.stringify(audits())).not.toContain('jean_paul');
    });

    it('déjà désabonné : sans effet ni audit ; inconnu : 404 ; identifiant invalide : 400', async () => {
      await http().post(`${adm}/${ID.unsubscribed}/unsubscribe`).set('Authorization', await as('admin')).expect(200);
      expect(audits()).toEqual([]);
      await http().post(`${adm}/${UNKNOWN}/unsubscribe`).set('Authorization', await as('admin')).expect(404);
      await http().post(`${adm}/pas-un-uuid/unsubscribe`).set('Authorization', await as('admin')).expect(400);
    });

    it('supprime sur demande (204) et audite ; inconnu : 404', async () => {
      await http().delete(`${adm}/${ID.confirmed}`).set('Authorization', await as('admin')).expect(204);
      expect(row(ID.confirmed)).toBeUndefined();
      expect(audits()[0]).toMatchObject({ action: 'newsletter_subscriber.delete', resource_id: ID.confirmed, metadata: {} });
      await http().delete(`${adm}/${UNKNOWN}`).set('Authorization', await as('admin')).expect(404);
    });
  });

  describe('GET /admin/newsletter/export', () => {
    it('CSV des seuls abonnés confirmés, protégé contre l’injection de formule, jamais en cache, audité', async () => {
      const res = await http().get(`${adm}/export`).set('Authorization', await as('admin')).expect(200);
      expect(res.headers['content-type']).toMatch(/^text\/csv; charset=utf-8/);
      expect(res.headers['content-disposition']).toBe('attachment; filename="infolettre-abonnes-confirmes.csv"');
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.text).toBe(
        '\uFEFF"email","langue","date_confirmation"\r\n' +
          '"marie@exemple.org","ht","2026-12-02T10:00:00.000Z"\r\n' +
          `"'=cmd|calc@exemple.org","en","2026-12-05T10:00:00.000Z"\r\n`,
      );
      expect(res.text).not.toMatch(/jean_paul|ancien/);
      expect(audits()[0]).toMatchObject({ action: 'newsletter_subscriber.export', resource_id: null, metadata: { count: 2 } });
    });
  });
});
