import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M2 Expertise & Services : routes publiques (/expertise, /services et
 * leurs fiches) et d'administration (/admin/expertise, /admin/services), sur
 * une base en mémoire inspirée des données initiales de 0003.
 * Les deux catalogues ont le même comportement : chaque scénario est joué
 * pour l'un et l'autre (describe.each).
 */

const USERS = {
  admin: '00000000-0000-4000-8000-00000000000a',
  editor: '00000000-0000-4000-8000-00000000000e',
  translator: '00000000-0000-4000-8000-00000000000f',
  inactive: '00000000-0000-4000-8000-000000000001',
};

const PAST = '2026-01-01T00:00:00.000Z';
const FUTURE = '2999-01-01T00:00:00.000Z';
const UNKNOWN_ID = '99999999-0000-4000-8000-000000000000';

interface Catalog {
  name: string;
  path: string;
  table: string;
  translationTable: string;
  foreignKey: string;
  /** Libellé dans l'API et la base : `name` (domaines) ou `title` (services). */
  label: 'name' | 'title';
  maxLabel: number;
  icons: [string, string];
  /** Icône de l'autre catalogue : refusée. */
  foreignIcon: string;
  ids: { first: string; second: string; draft: string; future: string };
  extra: Row;
}

const CATALOGS: Catalog[] = [
  {
    name: 'domaines d’expertise',
    path: 'expertise',
    table: 'expertise_domains',
    translationTable: 'expertise_translations',
    foreignKey: 'domain_id',
    label: 'name',
    maxLabel: 120,
    icons: ['public-health', 'health-policy'],
    foreignIcon: 'consulting',
    ids: {
      first: '50000000-0000-4000-8000-000000000001',
      second: '50000000-0000-4000-8000-000000000002',
      draft: '50000000-0000-4000-8000-000000000003',
      future: '50000000-0000-4000-8000-000000000004',
    },
    extra: { image_id: null },
  },
  {
    name: 'services',
    path: 'services',
    table: 'services',
    translationTable: 'service_translations',
    foreignKey: 'service_id',
    label: 'title',
    maxLabel: 160,
    icons: ['consulting', 'training'],
    foreignIcon: 'public-health',
    ids: {
      first: '60000000-0000-4000-8000-000000000001',
      second: '60000000-0000-4000-8000-000000000002',
      draft: '60000000-0000-4000-8000-000000000003',
      future: '60000000-0000-4000-8000-000000000004',
    },
    extra: {},
  },
];

/** Textes en brouillon ou à venir : jamais dans une réponse publique. */
const HIDDEN_TEXTS = ['Élément brouillon', 'Élément futur'];

function seed(c: Catalog): Record<string, Row[]> {
  const item = (id: string, slug: string, icon: string, sort_order: number, status: string, published_at: string | null): Row =>
    ({ id, slug, icon, sort_order, status, published_at, updated_at: PAST, ...c.extra });
  const tr = (id: string, locale: string, label: string, extra: Row = {}): Row => ({
    [c.foreignKey]: id,
    locale,
    [c.label]: label,
    short_description: `${label} : description courte`,
    description: null,
    seo_title: null,
    seo_description: null,
    updated_at: PAST,
    ...extra,
  });
  const { first, second, draft, future } = c.ids;
  return {
    admin_profiles: [
      { id: 'p-admin', user_id: USERS.admin, role: 'admin', is_active: true },
      { id: 'p-editor', user_id: USERS.editor, role: 'editor', is_active: true },
      { id: 'p-translator', user_id: USERS.translator, role: 'translator', is_active: true },
      { id: 'p-inactive', user_id: USERS.inactive, role: 'admin', is_active: false },
    ],
    audit_logs: [],
    // Ordre éditorial volontairement différent de l'ordre d'insertion.
    [c.table]: [
      item(second, 'deuxieme', c.icons[1], 20, 'published', PAST),
      item(first, 'premier', c.icons[0], 10, 'published', PAST),
      item(draft, 'brouillon', c.icons[0], 30, 'draft', null),
      item(future, 'futur', c.icons[0], 40, 'published', FUTURE),
    ],
    [c.translationTable]: [
      tr(first, 'fr', 'Premier', { description: '<p>Fiche détaillée</p>', seo_title: 'Premier | PIWÈT' }),
      tr(first, 'ht', 'Premye'),
      tr(second, 'fr', 'Deuxième'),
      tr(draft, 'fr', 'Élément brouillon'),
      tr(future, 'fr', 'Élément futur'),
    ],
  };
}

describe.each(CATALOGS)('Module M2 — $name (e2e)', (c) => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let token: (sub: string) => Promise<string>;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const as = async (user: keyof typeof USERS) => `Bearer ${await token(USERS[user])}`;
  const pub = `/api/v1/${c.path}`;
  const adm = `/api/v1/admin/${c.path}`;

  beforeAll(async () => {
    ({ app, queries, token } = await createTestApp((query) => db.resolve(query)));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    db = new MemoryDb(seed(c));
    queries.length = 0;
  });

  // ---------------------------------------------------------------------------
  describe(`GET /${c.path}`, () => {
    it('ne liste que le publié, dans l’ordre administrable, sans champ interne', async () => {
      const res = await http().get(`${pub}?locale=fr`).expect(200);
      expect(res.body).toEqual([
        { slug: 'premier', icon: c.icons[0], [c.label]: 'Premier', shortDescription: 'Premier : description courte', locale: 'fr', fallback: false },
        { slug: 'deuxieme', icon: c.icons[1], [c.label]: 'Deuxième', shortDescription: 'Deuxième : description courte', locale: 'fr', fallback: false },
      ]);
      const q = queries.find((x) => x.table === c.table)!;
      expect(q.filters).toContainEqual(['eq', 'status', 'published']);
      expect(q.filters.some(([op, col]) => op === 'lte' && col === 'published_at')).toBe(true);
      expect(q.order).toEqual([['sort_order', true]]);
      expect(q.columns).not.toMatch(/\*|\bid\b|status|updated_at|image_id/);
    });

    it('sert la langue demandée, sinon le français avec fallback: true', async () => {
      const res = await http().get(`${pub}?locale=ht`).expect(200);
      expect(res.body.map((e: Row) => [e[c.label], e.locale, e.fallback])).toEqual([
        ['Premye', 'ht', false],
        ['Deuxième', 'fr', true],
      ]);
    });

    it('langue par défaut sans paramètre ; 400 pour une langue inconnue ou un paramètre en trop', async () => {
      await http().get(pub).expect(200);
      await http().get(`${pub}?locale=de`).expect(400);
      await http().get(`${pub}?status=draft`).expect(400);
    });
  });

  // ---------------------------------------------------------------------------
  describe(`GET /${c.path}/:slug`, () => {
    it('renvoie la fiche publiée avec sa description détaillée', async () => {
      const res = await http().get(`${pub}/premier?locale=en`).expect(200);
      expect(res.body).toEqual({
        slug: 'premier',
        icon: c.icons[0],
        [c.label]: 'Premier',
        shortDescription: 'Premier : description courte',
        description: '<p>Fiche détaillée</p>',
        seoTitle: 'Premier | PIWÈT',
        seoDescription: null,
        locale: 'fr',
        fallback: true,
      });
    });

    it('404 pour un brouillon, une publication future ou un slug inconnu', async () => {
      for (const slug of ['brouillon', 'futur', 'inconnu']) {
        const res = await http().get(`${pub}/${slug}`).expect(404);
        expect(res.body.message).toBe('Contenu introuvable');
      }
    });

    it('400 pour un slug invalide', async () => {
      await http().get(`${pub}/Mauvais_Slug`).expect(400);
      await http().get(`${pub}/${'a'.repeat(81)}`).expect(400);
    });
  });

  it('un contenu en brouillon ou à venir n’est jamais renvoyé par l’API publique', async () => {
    const bodies = await Promise.all(
      [`${pub}?locale=fr`, `${pub}/brouillon`, `${pub}/futur`].map(async (url) => (await http().get(url)).body),
    );
    const text = JSON.stringify(bodies);
    for (const hidden of HIDDEN_TEXTS) expect(text).not.toContain(hidden);
  });

  // ---------------------------------------------------------------------------
  describe('accès refusé aux routes d’administration', () => {
    const { first } = c.ids;
    const routes: [method: 'get' | 'post' | 'patch' | 'put', url: string, send?: object][] = [
      ['get', adm],
      ['get', `${adm}/${first}`],
      ['post', adm, { slug: 'nouveau', icon: c.icons[0] }],
      ['patch', `${adm}/${first}`, { sortOrder: 5 }],
      ['put', `${adm}/${first}/translations/ht`, { [c.label]: 'Tèks' }],
      ['patch', `${adm}/${first}/status`, { status: 'draft' }],
    ];

    it.each(routes)('%s %s sans jeton → 401', async (method, url, send) => {
      await http()[method](url).send(send).expect(401);
    });

    it.each(routes)('%s %s compte inactif → 401', async (method, url, send) => {
      await http()[method](url).set('Authorization', await as('inactive')).send(send).expect(401);
    });

    it.each([
      ['editor', 'post', adm, { slug: 'nouveau', icon: c.icons[0] }],
      ['translator', 'post', adm, { slug: 'nouveau', icon: c.icons[0] }],
      ['translator', 'patch', `${adm}/${first}`, { sortOrder: 5 }],
      ['translator', 'patch', `${adm}/${first}/status`, { status: 'draft' }],
      ['editor', 'patch', `${adm}/${first}/status`, { status: 'archived' }],
      ['translator', 'put', `${adm}/${first}/translations/fr`, { [c.label]: 'Texte de référence' }],
    ] as const)('%s : %s %s → 403', async (user, method, url, send) => {
      const res = await http()[method](url).set('Authorization', await as(user)).send(send).expect(403);
      expect(res.body.message).toBe('Accès refusé');
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it.each([
      ['patch', `${adm}/${first}`, { status: 'published' }],
      ['patch', `${adm}/${first}`, { published_at: PAST }],
      ['patch', `${adm}/${first}`, { imageId: UNKNOWN_ID }],
      ['patch', `${adm}/${first}`, { owner_id: 'x' }],
      ['patch', `${adm}/${first}`, { sortOrder: null }],
      ['patch', `${adm}/${first}`, { icon: c.foreignIcon }],
      ['patch', `${adm}/${first}`, { icon: '<svg onload=alert(1)>' }],
      ['post', adm, { slug: 'x', icon: c.icons[0], status: 'published' }],
      ['post', adm, { slug: 'Pas Un Slug', icon: c.icons[0] }],
      ['patch', `${adm}/${first}/status`, { status: 'online' }],
      ['put', `${adm}/${first}/translations/ht`, { [c.label]: 'x'.repeat(c.maxLabel + 1) }],
      ['put', `${adm}/${first}/translations/ht`, { [c.label]: 'x', shortDescription: 'x'.repeat(401) }],
      ['put', `${adm}/${first}/translations/ht`, { [c.label]: 'x', seoTitle: 'x'.repeat(71) }],
      ['put', `${adm}/${first}/translations/ht`, { shortDescription: 'sans libellé' }],
      ['put', `${adm}/${first}/translations/de`, { [c.label]: 'x' }],
      ['get', `${adm}?limit=51`],
      ['get', `${adm}/pas-un-uuid`],
    ] as const)('champ ou paramètre interdit : %s %s → 400', async (method, url, send?: object) => {
      await http()[method](url).set('Authorization', await as('admin')).send(send).expect(400);
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it.each([
      ['get', `${adm}/${UNKNOWN_ID}`],
      ['patch', `${adm}/${UNKNOWN_ID}`, { sortOrder: 2 }],
      ['put', `${adm}/${UNKNOWN_ID}/translations/ht`, { [c.label]: 'x' }],
      ['patch', `${adm}/${UNKNOWN_ID}/status`, { status: 'published' }],
    ] as const)('ressource inconnue : %s %s → 404', async (method, url, send?: object) => {
      await http()[method](url).set('Authorization', await as('admin')).send(send).expect(404);
    });
  });

  // ---------------------------------------------------------------------------
  describe('administration', () => {
    it('liste paginée de tous les statuts, filtrable (traducteur)', async () => {
      const res = await http().get(`${adm}?page=1&limit=3`).set('Authorization', await as('translator')).expect(200);
      expect(res.body.data.map((e: Row) => e.slug)).toEqual(['premier', 'deuxieme', 'brouillon']);
      expect(res.body.meta).toEqual({ page: 1, limit: 3, total: 4, totalPages: 2 });
      expect(res.body.data[0].translations[0]).toHaveProperty(c.label, 'Premier');
      const drafts = await http().get(`${adm}?status=draft`).set('Authorization', await as('translator')).expect(200);
      expect(drafts.body.data.map((e: Row) => e.slug)).toEqual(['brouillon']);
    });

    it('l’administrateur crée un élément en brouillon, audité sans contenu', async () => {
      const res = await http()
        .post(adm)
        .set('Authorization', await as('admin'))
        .send({ slug: 'nouveau', icon: c.icons[1], sortOrder: 50 })
        .expect(201);
      expect(res.body).toMatchObject({ slug: 'nouveau', icon: c.icons[1], sortOrder: 50, status: 'draft', translations: [] });
      expect(db.rows('audit_logs')).toEqual([
        expect.objectContaining({
          actor_id: 'p-admin',
          action: `${c.path}.create`,
          resource: c.path,
          resource_id: res.body.id,
          metadata: { fields: ['slug', 'icon', 'sort_order'] },
        }),
      ]);
      await http().get(`${pub}/nouveau`).expect(404);
    });

    it('slug déjà utilisé → 409, sans détail de la base', async () => {
      const res = await http()
        .post(adm)
        .set('Authorization', await as('admin'))
        .send({ slug: 'premier', icon: c.icons[0] })
        .expect(409);
      expect(JSON.stringify(res.body)).not.toContain('duplicate');
    });

    it('l’éditeur réordonne : l’ordre public suit, la modification est auditée', async () => {
      await http()
        .patch(`${adm}/${c.ids.second}`)
        .set('Authorization', await as('editor'))
        .send({ sortOrder: 5 })
        .expect(200);
      const res = await http().get(pub).expect(200);
      expect(res.body.map((e: Row) => e.slug)).toEqual(['deuxieme', 'premier']);
      expect(db.rows('audit_logs')).toEqual([
        expect.objectContaining({ action: `${c.path}.update`, metadata: { fields: ['sort_order'] } }),
      ]);
    });

    it('le traducteur traduit en HT ; la fiche détaillée est assainie', async () => {
      const res = await http()
        .put(`${adm}/${c.ids.second}/translations/ht`)
        .set('Authorization', await as('translator'))
        .send({
          [c.label]: ' Dezyèm ',
          description: '<p>Detay<script>alert(1)</script><img src=x onerror=alert(1)><a href="http://x.org">lyen</a></p>',
        })
        .expect(200);
      const ht = res.body.translations.find((t: Row) => t.locale === 'ht');
      expect(ht).toMatchObject({ [c.label]: 'Dezyèm', shortDescription: null });
      expect(ht.description).toBe('<p>Detay<a rel="noopener noreferrer" target="_blank">lyen</a></p>');
      expect(db.rows('audit_logs')).toEqual([
        expect.objectContaining({ actor_id: 'p-translator', action: `${c.path}.translate`, metadata: expect.objectContaining({ locale: 'ht' }) }),
      ]);
      const pubRes = await http().get(`${pub}/deuxieme?locale=ht`).expect(200);
      expect(pubRes.body).toMatchObject({ [c.label]: 'Dezyèm', locale: 'ht', fallback: false });
    });

    it('publier sans traduction française → 409', async () => {
      const created = await http()
        .post(adm)
        .set('Authorization', await as('admin'))
        .send({ slug: 'sans-fr', icon: c.icons[0] })
        .expect(201);
      await http()
        .put(`${adm}/${created.body.id}/translations/ht`)
        .set('Authorization', await as('translator'))
        .send({ [c.label]: 'San fransè' })
        .expect(200);
      await http()
        .patch(`${adm}/${created.body.id}/status`)
        .set('Authorization', await as('editor'))
        .send({ status: 'published' })
        .expect(409);
    });

    it('l’éditeur publie puis dépublie ; l’administrateur archive', async () => {
      const { draft, first } = c.ids;
      const published = await http()
        .patch(`${adm}/${draft}/status`)
        .set('Authorization', await as('editor'))
        .send({ status: 'published' })
        .expect(200);
      expect(published.body.publishedAt).toEqual(expect.any(String));
      expect((await http().get(`${pub}/brouillon`).expect(200)).body[c.label]).toBe('Élément brouillon');

      await http()
        .patch(`${adm}/${first}/status`)
        .set('Authorization', await as('editor'))
        .send({ status: 'draft' })
        .expect(200);
      await http().get(`${pub}/premier`).expect(404);

      await http()
        .patch(`${adm}/${first}/status`)
        .set('Authorization', await as('admin'))
        .send({ status: 'archived' })
        .expect(200);
      expect(db.rows('audit_logs').map((l) => [l.action, l.metadata])).toEqual([
        [`${c.path}.status`, { from: 'draft', to: 'published' }],
        [`${c.path}.status`, { from: 'published', to: 'draft' }],
        [`${c.path}.status`, { from: 'draft', to: 'archived' }],
      ]);
    });

    it('échec du journal d’audit → 500 générique', async () => {
      db.failNext.add('audit_logs');
      const res = await http()
        .patch(`${adm}/${c.ids.first}`)
        .set('Authorization', await as('editor'))
        .send({ sortOrder: 3 })
        .expect(500);
      expect(res.body.message).toBe('Une erreur interne est survenue. Merci de réessayer plus tard.');
      expect(res.body.requestId).toEqual(expect.any(String));
      expect(JSON.stringify(res.body)).not.toMatch(/relation|audit_logs|stack/i);
    });
  });
});
