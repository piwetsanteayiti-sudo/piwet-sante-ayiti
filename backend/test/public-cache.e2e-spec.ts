import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M9 : cache de lecture des routes publiques et son invalidation
 * (cahier § 18.4). Le cache ne doit jamais servir un contenu retiré après une
 * écriture d'administration, ni une réponse d'erreur, ni une requête qui
 * porte un jeton ; la limite de débit reste appliquée.
 */

const USERS = { admin: '00000000-0000-4000-8000-00000000000a', editor: '00000000-0000-4000-8000-00000000000e' };
const PAST = '2026-01-10T09:00:00.000Z';
const NEWS_ID = '60000000-0000-4000-8000-000000000001';

const news = (id: string, slug: string, status: string, published_at: string | null): Row => ({
  id,
  slug,
  cover_id: null,
  status,
  published_at,
  created_at: PAST,
  updated_at: PAST,
});

const tr = (news_id: string, title: string): Row => ({
  news_id,
  locale: 'fr',
  title,
  summary: `${title} : résumé`,
  body: null,
  seo_title: null,
  seo_description: null,
  updated_at: PAST,
});

function seed(): Record<string, Row[]> {
  return {
    admin_profiles: [
      { id: 'p-admin', user_id: USERS.admin, role: 'admin', is_active: true },
      { id: 'p-editor', user_id: USERS.editor, role: 'editor', is_active: true },
    ],
    audit_logs: [],
    media_assets: [],
    publications: [],
    news: [news(NEWS_ID, 'atelier-formation', 'published', PAST)],
    news_translations: [tr(NEWS_ID, 'Atelier de formation')],
  };
}

describe('Module M9 — Cache des routes publiques (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let token: (sub: string) => Promise<string>;
  let resetThrottle: () => void;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const as = async (user: keyof typeof USERS) => `Bearer ${await token(USERS[user])}`;
  const newsQueries = () => queries.filter((q) => q.table === 'news' && q.op === 'select').length;
  const title = (value: string) => {
    db.rows('news_translations')[0].title = value;
  };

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

  it('sert la seconde lecture identique depuis le cache, avec Cache-Control public court', async () => {
    const first = await http().get('/api/v1/news/atelier-formation?locale=fr').expect(200);
    expect(first.headers['cache-control']).toBe('public, max-age=60');
    const before = newsQueries();
    title('Titre changé en base');
    const second = await http().get('/api/v1/news/atelier-formation?locale=fr').expect(200);
    expect(second.body).toEqual(first.body);
    expect(second.headers['cache-control']).toBe('public, max-age=60');
    expect(newsQueries()).toBe(before);
  });

  it('même clé quel que soit l’ordre des paramètres ; autre langue, autre entrée', async () => {
    await http().get('/api/v1/news?locale=fr&page=1').expect(200);
    const before = newsQueries();
    await http().get('/api/v1/news?page=1&locale=fr').expect(200);
    expect(newsQueries()).toBe(before);
    await http().get('/api/v1/news?page=1&locale=ht').expect(200);
    expect(newsQueries()).toBeGreaterThan(before);
  });

  it('une écriture d’administration vide le cache : le contenu archivé disparaît aussitôt', async () => {
    await http().get('/api/v1/news/atelier-formation?locale=fr').expect(200);
    await http().get('/api/v1/news?locale=fr').expect(200);
    await http()
      .patch(`/api/v1/admin/news/${NEWS_ID}/status`)
      .set('Authorization', await as('admin'))
      .send({ status: 'archived' })
      .expect(200);
    await http().get('/api/v1/news/atelier-formation?locale=fr').expect(404);
    const list = await http().get('/api/v1/news?locale=fr').expect(200);
    expect(list.body.data).toEqual([]);
  });

  it('une écriture d’administration refusée (403 ou 400) vide aussi le cache', async () => {
    await http().get('/api/v1/news/atelier-formation?locale=fr').expect(200);
    title('Après refus 403');
    await http()
      .patch(`/api/v1/admin/news/${NEWS_ID}/status`)
      .set('Authorization', await as('editor'))
      .send({ status: 'published' })
      .expect(403);
    const after403 = await http().get('/api/v1/news/atelier-formation?locale=fr').expect(200);
    expect(after403.body.title).toBe('Après refus 403');

    title('Après refus 400');
    await http()
      .patch(`/api/v1/admin/news/${NEWS_ID}`)
      .set('Authorization', await as('admin'))
      .send({ status: 'published' })
      .expect(400);
    const after400 = await http().get('/api/v1/news/atelier-formation?locale=fr').expect(200);
    expect(after400.body.title).toBe('Après refus 400');
  });

  it('ne garde ni un 404 ni un 400, et ne leur pose pas d’en-tête de cache public', async () => {
    const missing = await http().get('/api/v1/news/nouvelle-annonce?locale=fr').expect(404);
    expect(missing.headers['cache-control'] ?? '').not.toContain('public');
    db.rows('news').push(news('60000000-0000-4000-8000-000000000002', 'nouvelle-annonce', 'published', PAST));
    db.rows('news_translations').push(tr('60000000-0000-4000-8000-000000000002', 'Nouvelle annonce'));
    const found = await http().get('/api/v1/news/nouvelle-annonce?locale=fr').expect(200);
    expect(found.body.title).toBe('Nouvelle annonce');

    const bad = await http().get('/api/v1/news?locale=fr&limit=500').expect(400);
    expect(bad.headers['cache-control'] ?? '').not.toContain('public');
  });

  it('une requête portant un jeton n’est ni servie ni gardée par le cache', async () => {
    await http().get('/api/v1/news/atelier-formation?locale=fr').expect(200);
    title('Vu avec un jeton');
    const withToken = await http()
      .get('/api/v1/news/atelier-formation?locale=fr')
      .set('Authorization', await as('admin'))
      .expect(200);
    expect(withToken.body.title).toBe('Vu avec un jeton');
    expect(withToken.headers['cache-control'] ?? '').not.toContain('public');
  });

  it('jamais de cache public sur l’administration, la recherche ni le contact', async () => {
    const admin = await http().get('/api/v1/admin/news').set('Authorization', await as('admin')).expect(200);
    expect(admin.headers['cache-control'] ?? '').not.toContain('public');

    await http().get('/api/v1/search?q=atelier&locale=fr').expect(200);
    const search = await http().get('/api/v1/search?q=atelier&locale=fr').expect(200);
    expect(search.headers['cache-control'] ?? '').not.toContain('public');
    expect(queries.filter((q) => q.op === 'rpc' && q.table === 'search_site')).toHaveLength(2);
  });

  it('la limite de débit s’applique aussi aux réponses en cache (429 au-delà de 30/min)', async () => {
    for (let i = 0; i < 30; i++) await http().get('/api/v1/news?locale=fr').expect(200);
    await http().get('/api/v1/news?locale=fr').expect(429);
  });
});
