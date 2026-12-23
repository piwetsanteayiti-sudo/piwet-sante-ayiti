import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M8 : infolettre désactivée (valeur par défaut, NEWSLETTER_ENABLED
 * absent) — ses routes publiques répondent 404 sans toucher à la base.
 */
describe('Module M8 — Infolettre désactivée (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  const db = new MemoryDb({ newsletter_subscribers: [] });

  beforeAll(async () => {
    ({ app, queries } = await createTestApp((query) => db.resolve(query)));
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['subscriptions', { email: 'marie@exemple.org', locale: 'fr', consent: true }],
    ['confirmations', { token: 'A'.repeat(43) }],
    ['unsubscriptions', { token: 'A'.repeat(43) }],
  ])('POST /newsletter/%s : 404', async (path, body) => {
    await request(app.getHttpServer()).post(`/api/v1/newsletter/${path}`).send(body).expect(404);
    expect(queries).toHaveLength(0);
  });
});
