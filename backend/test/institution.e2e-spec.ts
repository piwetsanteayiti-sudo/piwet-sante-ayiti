import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M1 Institution : routes publiques (/pages/:slug, /about, /founder)
 * et d'administration (/admin/pages, /admin/about, /admin/founder), sur une
 * base en mémoire qui reprend les données initiales de 0002_institution.sql.
 */

const USERS = {
  admin: '00000000-0000-4000-8000-00000000000a',
  editor: '00000000-0000-4000-8000-00000000000e',
  translator: '00000000-0000-4000-8000-00000000000f',
  inactive: '00000000-0000-4000-8000-000000000001',
};

const ID = {
  accueil: '10000000-0000-4000-8000-000000000001',
  aPropos: '10000000-0000-4000-8000-000000000002',
  histoire: '10000000-0000-4000-8000-000000000003',
  nature: '10000000-0000-4000-8000-000000000004',
  futur: '10000000-0000-4000-8000-000000000005',
  equite: '20000000-0000-4000-8000-000000000001',
  brouillonValeur: '20000000-0000-4000-8000-000000000002',
  ag: '30000000-0000-4000-8000-000000000001',
  ca: '30000000-0000-4000-8000-000000000002',
  founder: '40000000-0000-4000-8000-000000000001',
  inconnu: '99999999-0000-4000-8000-000000000000',
};

const PAST = '2026-01-01T00:00:00.000Z';
const FUTURE = '2999-01-01T00:00:00.000Z';

/** Textes « À valider » : ne doivent jamais apparaître dans une réponse publique. */
const DRAFT_TEXTS = ['à but non lucratif', 'SIJUSTE', 'Assemblée générale', 'Conseil', 'Valeur brouillon', 'Page future'];

const page = (id: string, slug: string, page_type: string, sort_order: number, status: string, published_at: string | null): Row =>
  ({ id, slug, page_type, sort_order, status, published_at, updated_at: PAST });
const pageTr = (page_id: string, locale: string, title: string, extra: Row = {}): Row =>
  ({ page_id, locale, title, summary: null, body: null, seo_title: null, seo_description: null, updated_at: PAST, ...extra });

function seed(): Record<string, Row[]> {
  return {
    admin_profiles: [
      { id: 'p-admin', user_id: USERS.admin, role: 'admin', is_active: true },
      { id: 'p-editor', user_id: USERS.editor, role: 'editor', is_active: true },
      { id: 'p-translator', user_id: USERS.translator, role: 'translator', is_active: true },
      { id: 'p-inactive', user_id: USERS.inactive, role: 'admin', is_active: false },
    ],
    audit_logs: [],
    pages: [
      page(ID.accueil, 'accueil', 'home', 0, 'published', PAST),
      page(ID.aPropos, 'a-propos', 'about', 0, 'published', PAST),
      page(ID.histoire, 'histoire', 'about_section', 10, 'published', PAST),
      page(ID.nature, 'nature', 'about_section', 40, 'draft', null),
      page(ID.futur, 'futur', 'about_section', 50, 'published', FUTURE),
    ],
    page_translations: [
      pageTr(ID.accueil, 'fr', 'La connaissance pour transformer la santé.', { summary: 'Nous mettons l’expertise…' }),
      pageTr(ID.aPropos, 'fr', 'À propos de nous'),
      pageTr(ID.histoire, 'fr', 'Notre histoire', { body: 'Piwèt Sante Ayiti est née…' }),
      pageTr(ID.histoire, 'ht', 'Istwa nou'),
      pageTr(ID.nature, 'fr', 'Nature de l’organisation', { body: 'Organisation à but non lucratif' }),
      pageTr(ID.futur, 'fr', 'Page future'),
    ],
    institution_values: [
      { id: ID.equite, code: 'equite-en-sante', icon: 'equity', sort_order: 10, status: 'published', published_at: PAST, updated_at: PAST },
      { id: ID.brouillonValeur, code: 'brouillon', icon: 'ethics', sort_order: 20, status: 'draft', published_at: null, updated_at: PAST },
    ],
    value_translations: [
      { value_id: ID.equite, locale: 'fr', label: 'Équité en santé', description: null, updated_at: PAST },
      { value_id: ID.brouillonValeur, locale: 'fr', label: 'Valeur brouillon', description: null, updated_at: PAST },
    ],
    governance_bodies: [
      { id: ID.ag, code: 'assemblee-generale', parent_id: null, sort_order: 10, status: 'draft', published_at: null, updated_at: PAST },
      { id: ID.ca, code: 'conseil-administration', parent_id: ID.ag, sort_order: 20, status: 'draft', published_at: null, updated_at: PAST },
    ],
    governance_translations: [
      { body_id: ID.ag, locale: 'fr', name: 'Assemblée générale', role: 'Organe suprême', description: null, updated_at: PAST },
      { body_id: ID.ca, locale: 'fr', name: 'Conseil d’administration', role: 'Orientation et contrôle', description: null, updated_at: PAST },
    ],
    founder_profile: [
      { id: ID.founder, singleton: true, full_name: 'Guivemy-Fédelson SIJUSTE', profile_url: null, portrait_id: null, status: 'draft', published_at: null, updated_at: PAST },
    ],
    founder_translations: [
      {
        founder_id: ID.founder,
        locale: 'fr',
        role: 'Fondateur – Président-Directeur Général',
        education: ['Licence en Gestion des Services de Santé'],
        short_bio: 'Spécialiste en gestion des services de santé',
        biography: null,
        updated_at: PAST,
      },
    ],
  };
}

describe('Module M1 Institution (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let token: (sub: string) => Promise<string>;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const as = async (user: keyof typeof USERS) => `Bearer ${await token(USERS[user])}`;
  const publicResponses = async () =>
    JSON.stringify(
      await Promise.all(
        ['/api/v1/about?locale=fr', '/api/v1/pages/nature', '/api/v1/pages/futur', '/api/v1/founder'].map(
          async (url) => (await http().get(url)).body,
        ),
      ),
    );

  beforeAll(async () => {
    ({ app, queries, token } = await createTestApp((query) => db.resolve(query)));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    db = new MemoryDb(seed());
    queries.length = 0;
  });

  // ---------------------------------------------------------------------------
  describe('GET /pages/:slug', () => {
    it('renvoie une page publiée, colonnes explicites et filtres de publication', async () => {
      const res = await http().get('/api/v1/pages/accueil?locale=fr').expect(200);
      expect(res.body).toEqual({
        slug: 'accueil',
        type: 'home',
        title: 'La connaissance pour transformer la santé.',
        summary: 'Nous mettons l’expertise…',
        body: null,
        seoTitle: null,
        seoDescription: null,
        locale: 'fr',
        fallback: false,
      });
      const q = queries.find((x) => x.table === 'pages')!;
      expect(q.filters).toContainEqual(['eq', 'status', 'published']);
      expect(q.filters.some(([op, col]) => op === 'lte' && col === 'published_at')).toBe(true);
      expect(q.columns).not.toMatch(/\*|\bid\b|status|updated_at/);
    });

    it('sert la traduction demandée, sinon le français avec fallback: true', async () => {
      expect((await http().get('/api/v1/pages/histoire?locale=ht').expect(200)).body).toMatchObject({
        title: 'Istwa nou',
        locale: 'ht',
        fallback: false,
      });
      expect((await http().get('/api/v1/pages/accueil?locale=en').expect(200)).body).toMatchObject({
        locale: 'fr',
        fallback: true,
      });
    });

    it('404 pour un brouillon, une publication future ou un slug inconnu', async () => {
      for (const slug of ['nature', 'futur', 'inconnue']) {
        const res = await http().get(`/api/v1/pages/${slug}`).expect(404);
        expect(res.body.message).toBe('Contenu introuvable');
      }
    });

    it('400 pour un slug invalide, une langue inconnue ou un paramètre en trop', async () => {
      await http().get('/api/v1/pages/Mauvais_Slug').expect(400);
      await http().get('/api/v1/pages/accueil?locale=de').expect(400);
      await http().get('/api/v1/pages/accueil?status=draft').expect(400);
    });
  });

  // ---------------------------------------------------------------------------
  describe('GET /about', () => {
    it('ne renvoie que des contenus publiés, sans champ interne', async () => {
      const res = await http().get('/api/v1/about?locale=fr').expect(200);
      expect(res.body.intro).toMatchObject({ slug: 'a-propos', title: 'À propos de nous' });
      expect(res.body.sections.map((s: { slug: string }) => s.slug)).toEqual(['histoire']);
      expect(res.body.values).toEqual([
        { code: 'equite-en-sante', icon: 'equity', label: 'Équité en santé', description: null, locale: 'fr', fallback: false },
      ]);
      expect(res.body.governance).toEqual([]);
      expect(JSON.stringify(res.body)).not.toMatch(/"(id|status|published_at|updated_at|parent_id)"/);
    });

    it('400 pour une langue inconnue', async () => {
      await http().get('/api/v1/about?locale=kr').expect(400);
    });
  });

  // ---------------------------------------------------------------------------
  describe('GET /founder', () => {
    it('404 tant que le profil est en brouillon', async () => {
      await http().get('/api/v1/founder?locale=fr').expect(404);
    });
  });

  it('un contenu en brouillon n’est jamais renvoyé par l’API publique', async () => {
    const body = await publicResponses();
    for (const text of DRAFT_TEXTS) expect(body).not.toContain(text);
  });

  // ---------------------------------------------------------------------------
  describe('accès refusé aux routes d’administration', () => {
    const body = { title: 'Titre' };
    const routes: [method: 'get' | 'post' | 'patch' | 'put', url: string, send?: object][] = [
      ['get', '/api/v1/admin/pages'],
      ['get', `/api/v1/admin/pages/${ID.accueil}`],
      ['post', '/api/v1/admin/pages', { slug: 'nouvelle', pageType: 'standard' }],
      ['patch', `/api/v1/admin/pages/${ID.accueil}`, { sortOrder: 1 }],
      ['put', `/api/v1/admin/pages/${ID.accueil}/translations/ht`, body],
      ['patch', `/api/v1/admin/pages/${ID.accueil}/status`, { status: 'draft' }],
      ['get', '/api/v1/admin/about'],
      ['post', '/api/v1/admin/about/values', { code: 'x', icon: 'equity' }],
      ['patch', `/api/v1/admin/about/values/${ID.equite}/status`, { status: 'draft' }],
      ['put', `/api/v1/admin/about/governance/${ID.ag}/translations/ht`, { name: 'Asanble' }],
      ['get', '/api/v1/admin/founder'],
      ['patch', '/api/v1/admin/founder', { fullName: 'X' }],
      ['patch', '/api/v1/admin/founder/status', { status: 'published' }],
    ];

    it.each(routes)('%s %s sans jeton → 401', async (method, url, send) => {
      await http()[method](url).send(send).expect(401);
    });

    it.each(routes)('%s %s compte inactif → 401', async (method, url, send) => {
      await http()[method](url).set('Authorization', await as('inactive')).send(send).expect(401);
    });

    it.each([
      ['translator', 'post', '/api/v1/admin/pages', { slug: 'nouvelle', pageType: 'standard' }],
      ['translator', 'patch', `/api/v1/admin/pages/${ID.accueil}`, { sortOrder: 1 }],
      ['translator', 'patch', `/api/v1/admin/pages/${ID.accueil}/status`, { status: 'draft' }],
      ['translator', 'put', `/api/v1/admin/pages/${ID.accueil}/translations/fr`, { title: 'Texte de référence' }],
      ['editor', 'post', '/api/v1/admin/about/values', { code: 'nouvelle', icon: 'equity' }],
      ['editor', 'post', '/api/v1/admin/about/governance', { code: 'nouvel-organe' }],
      ['editor', 'patch', `/api/v1/admin/about/values/${ID.equite}/status`, { status: 'archived' }],
      ['editor', 'patch', `/api/v1/admin/about/governance/${ID.ag}/status`, { status: 'archived' }],
      ['editor', 'patch', '/api/v1/admin/founder/status', { status: 'published' }],
      ['translator', 'patch', '/api/v1/admin/founder', { fullName: 'X' }],
      ['translator', 'put', '/api/v1/admin/founder/translations/fr', { role: 'X', education: [] }],
    ] as const)('%s : %s %s → 403', async (user, method, url, send) => {
      const res = await http()[method](url).set('Authorization', await as(user)).send(send).expect(403);
      expect(res.body.message).toBe('Accès refusé');
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it.each([
      ['patch', `/api/v1/admin/pages/${ID.accueil}`, { status: 'published' }],
      ['patch', `/api/v1/admin/pages/${ID.accueil}`, { published_at: PAST }],
      ['post', '/api/v1/admin/pages', { slug: 'x', pageType: 'standard', status: 'published' }],
      ['patch', `/api/v1/admin/about/values/${ID.equite}`, { owner_id: 'x' }],
      ['patch', '/api/v1/admin/founder', { status: 'published' }],
      ['patch', '/api/v1/admin/founder', { portraitId: ID.inconnu }],
      ['patch', `/api/v1/admin/pages/${ID.accueil}/status`, { status: 'online' }],
      ['patch', '/api/v1/admin/founder', { profileUrl: 'http://exemple.org' }],
      ['patch', '/api/v1/admin/founder', { profileUrl: 'javascript:alert(1)' }],
      ['patch', `/api/v1/admin/pages/${ID.accueil}`, { sortOrder: null }],
      ['get', '/api/v1/admin/pages?limit=51'],
      ['get', '/api/v1/admin/pages/pas-un-uuid'],
      ['put', `/api/v1/admin/pages/${ID.accueil}/translations/de`, { title: 'x' }],
    ] as const)('champ ou paramètre interdit : %s %s → 400', async (method, url, send?: object) => {
      await http()[method](url).set('Authorization', await as('admin')).send(send).expect(400);
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it.each([
      ['get', `/api/v1/admin/pages/${ID.inconnu}`],
      ['patch', `/api/v1/admin/pages/${ID.inconnu}`, { sortOrder: 2 }],
      ['put', `/api/v1/admin/pages/${ID.inconnu}/translations/ht`, { title: 'x' }],
      ['patch', `/api/v1/admin/about/values/${ID.inconnu}/status`, { status: 'published' }],
      ['get', `/api/v1/admin/about/governance/${ID.inconnu}`],
    ] as const)('ressource inconnue : %s %s → 404', async (method, url, send?: object) => {
      await http()[method](url).set('Authorization', await as('admin')).send(send).expect(404);
    });
  });

  // ---------------------------------------------------------------------------
  describe('administration des pages', () => {
    it('liste paginée de tous les statuts (traducteur)', async () => {
      const res = await http()
        .get('/api/v1/admin/pages?page=1&limit=2')
        .set('Authorization', await as('translator'))
        .expect(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.meta).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3 });
      const drafts = await http()
        .get('/api/v1/admin/pages?status=draft')
        .set('Authorization', await as('translator'))
        .expect(200);
      expect(drafts.body.data.map((p: { slug: string }) => p.slug)).toEqual(['nature']);
    });

    it('création en brouillon, auditée sans contenu', async () => {
      const res = await http()
        .post('/api/v1/admin/pages')
        .set('Authorization', await as('editor'))
        .send({ slug: 'mentions-legales', pageType: 'standard' })
        .expect(201);
      expect(res.body).toMatchObject({ slug: 'mentions-legales', status: 'draft', translations: [] });
      expect(db.rows('audit_logs')).toEqual([
        expect.objectContaining({
          actor_id: 'p-editor',
          action: 'pages.create',
          resource: 'pages',
          resource_id: res.body.id,
          metadata: { fields: ['slug', 'page_type'] },
        }),
      ]);
    });

    it('slug déjà utilisé → 409, sans détail de la base', async () => {
      const res = await http()
        .post('/api/v1/admin/pages')
        .set('Authorization', await as('admin'))
        .send({ slug: 'accueil', pageType: 'home' })
        .expect(409);
      expect(JSON.stringify(res.body)).not.toContain('duplicate');
    });

    it('le traducteur traduit en HT ; le texte riche est assaini', async () => {
      const res = await http()
        .put(`/api/v1/admin/pages/${ID.histoire}/translations/ht`)
        .set('Authorization', await as('translator'))
        .send({
          title: 'Istwa nou',
          body: '<p onclick="x()">Tèks <script>alert(1)</script><a href="javascript:alert(1)">lyen</a> <a href="https://piwet.ht">sit</a></p><img src=x onerror=alert(1)>',
        })
        .expect(200);
      const ht = res.body.translations.find((t: { locale: string }) => t.locale === 'ht');
      // Script, gestionnaire d'événement, image et lien javascript: retirés ;
      // seul le lien https garde son href.
      expect(ht.body).toBe(
        '<p>Tèks <a rel="noopener noreferrer" target="_blank">lyen</a> <a href="https://piwet.ht" rel="noopener noreferrer" target="_blank">sit</a></p>',
      );
      const audit = db.rows('audit_logs')[0];
      expect(audit).toMatchObject({ action: 'pages.translate', metadata: { locale: 'ht', fields: expect.any(Array) } });
      expect(JSON.stringify(audit)).not.toContain('Istwa');
    });

    it('publier sans traduction française → 409', async () => {
      const created = await http()
        .post('/api/v1/admin/pages')
        .set('Authorization', await as('editor'))
        .send({ slug: 'sans-texte', pageType: 'standard' });
      await http()
        .patch(`/api/v1/admin/pages/${created.body.id}/status`)
        .set('Authorization', await as('editor'))
        .send({ status: 'published' })
        .expect(409);
    });

    it('publier rend la page publique ; dépublier la retire (404)', async () => {
      const auth = await as('editor');
      const res = await http().patch(`/api/v1/admin/pages/${ID.nature}/status`).set('Authorization', auth).send({ status: 'published' }).expect(200);
      expect(res.body.status).toBe('published');
      expect(res.body.publishedAt).toEqual(expect.any(String));
      await http().get('/api/v1/pages/nature?locale=fr').expect(200);

      await http().patch(`/api/v1/admin/pages/${ID.nature}/status`).set('Authorization', auth).send({ status: 'draft' }).expect(200);
      await http().get('/api/v1/pages/nature?locale=fr').expect(404);
      expect(db.rows('audit_logs').map((a) => a.metadata)).toEqual([
        { from: 'draft', to: 'published' },
        { from: 'published', to: 'draft' },
      ]);
    });

    it('échec du journal d’audit → 500 générique', async () => {
      db.failNext.add('audit_logs');
      const res = await http()
        .patch(`/api/v1/admin/pages/${ID.accueil}`)
        .set('Authorization', await as('editor'))
        .send({ sortOrder: 5 })
        .expect(500);
      expect(res.body.message).toBe('Une erreur interne est survenue. Merci de réessayer plus tard.');
      expect(JSON.stringify(res.body)).not.toContain('relation');
    });
  });

  // ---------------------------------------------------------------------------
  describe('administration de la page À propos', () => {
    it('archiver une valeur : administrateur seulement', async () => {
      await http()
        .patch(`/api/v1/admin/about/values/${ID.equite}/status`)
        .set('Authorization', await as('admin'))
        .send({ status: 'archived' })
        .expect(200);
      const res = await http().get('/api/v1/about').expect(200);
      expect(res.body.values).toEqual([]);
    });

    it('gouvernance : un organe ne se publie pas avant son parent', async () => {
      const auth = await as('editor');
      await http().patch(`/api/v1/admin/about/governance/${ID.ca}/status`).set('Authorization', auth).send({ status: 'published' }).expect(409);
      await http().patch(`/api/v1/admin/about/governance/${ID.ag}/status`).set('Authorization', auth).send({ status: 'published' }).expect(200);
      await http().patch(`/api/v1/admin/about/governance/${ID.ca}/status`).set('Authorization', auth).send({ status: 'published' }).expect(200);

      const about = await http().get('/api/v1/about?locale=fr').expect(200);
      expect(about.body.governance).toMatchObject([
        { code: 'assemblee-generale', children: [{ code: 'conseil-administration', children: [] }] },
      ]);

      // Dépublier le parent alors qu'un enfant est publié : refusé.
      await http().patch(`/api/v1/admin/about/governance/${ID.ag}/status`).set('Authorization', auth).send({ status: 'draft' }).expect(409);
    });

    it('gouvernance : une hiérarchie circulaire est refusée (400)', async () => {
      await http()
        .patch(`/api/v1/admin/about/governance/${ID.ag}`)
        .set('Authorization', await as('editor'))
        .send({ parentId: ID.ca })
        .expect(400);
      await http()
        .patch(`/api/v1/admin/about/governance/${ID.ag}`)
        .set('Authorization', await as('editor'))
        .send({ parentId: ID.inconnu })
        .expect(400);
    });
  });

  // ---------------------------------------------------------------------------
  describe('administration du fondateur', () => {
    it('l’administrateur publie le profil, qui devient public', async () => {
      await http()
        .patch('/api/v1/admin/founder/status')
        .set('Authorization', await as('admin'))
        .send({ status: 'published' })
        .expect(200);
      const res = await http().get('/api/v1/founder?locale=ht').expect(200);
      expect(res.body).toEqual({
        fullName: 'Guivemy-Fédelson SIJUSTE',
        portrait: null,
        profileUrl: null,
        role: 'Fondateur – Président-Directeur Général',
        education: ['Licence en Gestion des Services de Santé'],
        shortBio: 'Spécialiste en gestion des services de santé',
        biography: null,
        locale: 'fr',
        fallback: true,
      });
      expect(db.rows('audit_logs')[0]).toMatchObject({ action: 'founder_profile.status', actor_id: 'p-admin' });
    });

    it('l’éditeur modifie le profil et la biographie (assainie)', async () => {
      const auth = await as('editor');
      await http().patch('/api/v1/admin/founder').set('Authorization', auth).send({ profileUrl: 'https://exemple.org/profil' }).expect(200);
      const res = await http()
        .put('/api/v1/admin/founder/translations/fr')
        .set('Authorization', auth)
        .send({ role: 'Fondateur', education: ['Licence'], biography: '<p>Bio<script>x</script></p>' })
        .expect(200);
      expect(res.body).toMatchObject({ profileUrl: 'https://exemple.org/profil' });
      expect(res.body.translations[0]).toMatchObject({ role: 'Fondateur', biography: '<p>Bio</p>' });
    });
  });
});
