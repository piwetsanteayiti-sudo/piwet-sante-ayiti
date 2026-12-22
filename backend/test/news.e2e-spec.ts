import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { FakeStorage, RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M4 Actualités : liste et fiche publiques (/news), administration
 * (/admin/news), sur une base et un stockage en mémoire. Les contraintes SQL
 * de 0008 sont vérifiées à part, sur PostgreSQL ; ici on vérifie les règles
 * de l'API.
 */

const USERS = {
  admin: '00000000-0000-4000-8000-00000000000a',
  editor: '00000000-0000-4000-8000-00000000000e',
  translator: '00000000-0000-4000-8000-00000000000f',
  inactive: '00000000-0000-4000-8000-000000000001',
};

const DAY = 24 * 60 * 60 * 1000;
const OLD = '2026-01-10T09:00:00.000Z';
const RECENT = '2026-03-02T09:00:00.000Z';
const FUTURE = '2999-01-01T00:00:00.000Z';
const UNKNOWN_ID = '99999999-0000-4000-8000-000000000000';

const ID = {
  recent: '60000000-0000-4000-8000-000000000001',
  old: '60000000-0000-4000-8000-000000000002',
  draft: '60000000-0000-4000-8000-000000000003',
  scheduled: '60000000-0000-4000-8000-000000000004',
  archived: '60000000-0000-4000-8000-000000000005',
  noFr: '60000000-0000-4000-8000-000000000006',
};
const MEDIA = {
  coverPublic: '81000000-0000-4000-8000-000000000001',
  coverDraft: '81000000-0000-4000-8000-000000000002',
  imageFree: '81000000-0000-4000-8000-000000000003',
  pdfFree: '81000000-0000-4000-8000-000000000004',
};

/** Textes non publiés ou à venir : jamais dans une réponse publique. */
const HIDDEN_TEXTS = ['Brouillon secret', 'Annonce programmée', 'Ancienne archive'];

const media = (id: string, bucket: string, path: string, mime_type: string, extra: Row = {}): Row => ({
  id,
  bucket,
  path,
  mime_type,
  original_name: path.split('/')[1],
  size_bytes: 1000,
  alt_text: null,
  owner_id: 'p-editor',
  created_at: OLD,
  updated_at: OLD,
  ...extra,
});

const news = (id: string, slug: string, status: string, published_at: string | null, extra: Row = {}): Row => ({
  id,
  slug,
  cover_id: null,
  status,
  published_at,
  created_at: OLD,
  updated_at: OLD,
  ...extra,
});

const tr = (news_id: string, locale: string, title: string, extra: Row = {}): Row => ({
  news_id,
  locale,
  title,
  summary: `${title} : résumé`,
  body: null,
  seo_title: null,
  seo_description: null,
  updated_at: OLD,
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
    publications: [],
    expertise_domains: [],
    founder_profile: [],
    media_assets: [
      media(MEDIA.coverPublic, 'public-site-media', 'images/n1.webp', 'image/webp', { alt_text: 'Atelier de formation' }),
      media(MEDIA.coverDraft, 'private-editorial', 'images/n2.png', 'image/png'),
      media(MEDIA.imageFree, 'private-editorial', 'images/n3.jpg', 'image/jpeg'),
      media(MEDIA.pdfFree, 'private-editorial', 'documents/n4.pdf', 'application/pdf'),
    ],
    news: [
      news(ID.old, 'lancement-du-site', 'published', OLD),
      news(ID.recent, 'atelier-formation', 'published', RECENT, { cover_id: MEDIA.coverPublic, created_at: RECENT }),
      news(ID.draft, 'brouillon-secret', 'draft', null, { cover_id: MEDIA.coverDraft }),
      news(ID.scheduled, 'annonce-programmee', 'published', FUTURE),
      news(ID.archived, 'ancienne-archive', 'archived', OLD),
      news(ID.noFr, 'sans-francais', 'draft', null),
    ],
    news_translations: [
      tr(ID.recent, 'fr', 'Atelier de formation à Gonaïves', {
        body: '<p>Compte rendu</p>',
        seo_title: 'Atelier | PIWÈT',
        seo_description: 'Retour sur l’atelier',
      }),
      tr(ID.recent, 'ht', 'Atelye fòmasyon nan Gonayiv'),
      tr(ID.old, 'fr', 'Lancement du site'),
      tr(ID.draft, 'fr', 'Brouillon secret'),
      tr(ID.scheduled, 'fr', 'Annonce programmée'),
      tr(ID.archived, 'fr', 'Ancienne archive'),
      tr(ID.noFr, 'ht', 'San tèks fransè'),
    ],
  };
}

function seedStorage(storage: FakeStorage, db: MemoryDb): void {
  storage.objects.clear();
  storage.failNext.clear();
  for (const m of db.rows('media_assets')) {
    storage.objects.set(`${m.bucket as string}/${m.path as string}`, { size: m.size_bytes as number, contentType: m.mime_type as string });
  }
}

describe('Module M4 — Actualités (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let storage: FakeStorage;
  let token: (sub: string) => Promise<string>;
  let resetThrottle: () => void;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const as = async (user: keyof typeof USERS) => `Bearer ${await token(USERS[user])}`;
  const pub = '/api/v1/news';
  const adm = '/api/v1/admin/news';
  const mediaRow = (id: string) => db.rows('media_assets').find((m) => m.id === id)!;
  const newsRow = (id: string) => db.rows('news').find((n) => n.id === id);
  const actions = () => db.rows('audit_logs').map((a) => a.action);
  const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

  beforeAll(async () => {
    ({ app, queries, storage, token, resetThrottle } = await createTestApp((query) => db.resolve(query)));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    db = new MemoryDb(seed());
    seedStorage(storage, db);
    queries.length = 0;
    resetThrottle();
  });

  // ---------------------------------------------------------------------------
  describe('GET /news', () => {
    it('ne liste que le publié dont la date est atteinte, de la plus récente à la plus ancienne', async () => {
      const res = await http().get(`${pub}?locale=fr`).expect(200);
      expect(res.body.data.map((n: Row) => n.slug)).toEqual(['atelier-formation', 'lancement-du-site']);
      expect(res.body.meta).toEqual({ page: 1, limit: 9, total: 2, totalPages: 1 });
    });

    it('renvoie une carte sans champ interne, avec l’URL publique de la couverture', async () => {
      const res = await http().get(`${pub}?locale=fr`).expect(200);
      expect(res.body.data[0]).toEqual({
        slug: 'atelier-formation',
        publishedAt: RECENT,
        title: 'Atelier de formation à Gonaïves',
        summary: 'Atelier de formation à Gonaïves : résumé',
        cover: { url: 'https://projet-de-test.supabase.co/storage/v1/object/public/public-site-media/images/n1.webp', alt: 'Atelier de formation' },
        locale: 'fr',
        fallback: false,
      });
      expect(res.body.data[1].cover).toBeNull();
      const list = queries.find((q) => q.table === 'news')!;
      expect(list.filters).toContainEqual(['eq', 'status', 'published']);
      expect(list.filters.some(([op, col]) => op === 'lte' && col === 'published_at')).toBe(true);
      expect(list.columns).not.toMatch(/\*|status|owner_id|body/);
      expect(list.order[0]).toEqual(['published_at', false]);
    });

    it('pagine (limit ≤ 50) et donne le total au-delà de la dernière page', async () => {
      const second = await http().get(`${pub}?limit=1&page=2`).expect(200);
      expect(second.body.data.map((n: Row) => n.slug)).toEqual(['lancement-du-site']);
      expect(second.body.meta).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
      const beyond = await http().get(`${pub}?limit=1&page=9`).expect(200);
      expect(beyond.body.data).toEqual([]);
      expect(beyond.body.meta.total).toBe(2);
    });

    it('sert la langue demandée, sinon le français avec fallback: true ; HT par défaut', async () => {
      const res = await http().get(pub).expect(200);
      expect(res.body.data.map((n: Row) => [n.title, n.locale, n.fallback])).toEqual([
        ['Atelye fòmasyon nan Gonayiv', 'ht', false],
        ['Lancement du site', 'fr', true],
      ]);
    });

    it.each(['limit=51', 'limit=0', 'page=0', 'page=1001', 'locale=de', 'status=draft', 'q=atelier', 'limit=abc'])(
      '400 pour ?%s',
      async (qs) => {
        await http().get(`${pub}?${qs}`).expect(400);
      },
    );

    it('limite le débit de la liste à 30 requêtes par minute (429 ensuite) ; la fiche reste servie', async () => {
      for (let i = 0; i < 30; i++) await http().get(pub).expect(200);
      await http().get(pub).expect(429);
      await http().get(`${pub}/atelier-formation`).expect(200);
    });
  });

  // ---------------------------------------------------------------------------
  describe('GET /news/:slug', () => {
    it('renvoie la fiche publiée détaillée, sans champ interne', async () => {
      const res = await http().get(`${pub}/atelier-formation?locale=es`).expect(200);
      expect(res.body).toEqual({
        slug: 'atelier-formation',
        publishedAt: RECENT,
        title: 'Atelier de formation à Gonaïves',
        summary: 'Atelier de formation à Gonaïves : résumé',
        cover: expect.objectContaining({ alt: 'Atelier de formation' }),
        body: '<p>Compte rendu</p>',
        seoTitle: 'Atelier | PIWÈT',
        seoDescription: 'Retour sur l’atelier',
        locale: 'fr',
        fallback: true,
      });
    });

    it('404 pour un brouillon, une actualité programmée, archivée ou inconnue', async () => {
      for (const slug of ['brouillon-secret', 'annonce-programmee', 'ancienne-archive', 'inconnue']) {
        const res = await http().get(`${pub}/${slug}`).expect(404);
        expect(res.body.message).toBe('Contenu introuvable');
      }
    });

    it('n’expose pas une couverture restée privée', async () => {
      mediaRow(MEDIA.coverPublic).bucket = 'private-editorial';
      const res = await http().get(`${pub}/atelier-formation`).expect(200);
      expect(res.body.cover).toBeNull();
    });

    it('400 pour un slug invalide ou une langue inconnue', async () => {
      await http().get(`${pub}/Mauvais_Slug`).expect(400);
      await http().get(`${pub}/atelier-formation?locale=de`).expect(400);
    });
  });

  it('un contenu non publié, archivé ou programmé n’est jamais renvoyé par l’API publique', async () => {
    const urls = [pub, `${pub}?locale=fr&limit=50`, `${pub}/brouillon-secret`, `${pub}/annonce-programmee`, `${pub}/ancienne-archive`];
    const bodies = await Promise.all(urls.map(async (url) => (await http().get(url)).body));
    const text = JSON.stringify(bodies);
    for (const hidden of HIDDEN_TEXTS) expect(text).not.toContain(hidden);
    expect(text).not.toContain('private-editorial');
  });

  // ---------------------------------------------------------------------------
  describe('accès refusé aux routes d’administration', () => {
    const routes: [method: 'get' | 'post' | 'patch' | 'put' | 'delete', url: string, send?: object][] = [
      ['get', adm],
      ['get', `${adm}/${ID.draft}`],
      ['post', adm, { slug: 'nouvelle' }],
      ['patch', `${adm}/${ID.draft}`, { slug: 'autre' }],
      ['put', `${adm}/${ID.draft}/translations/ht`, { title: 'Tit' }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'review' }],
      ['delete', `${adm}/${ID.draft}`],
    ];

    it.each(routes)('%s %s sans jeton → 401', async (method, url, send) => {
      await http()[method](url).send(send).expect(401);
    });

    it.each(routes)('%s %s compte inactif → 401', async (method, url, send) => {
      await http()[method](url).set('Authorization', await as('inactive')).send(send).expect(401);
    });

    it.each([
      ['translator', 'post', adm, { slug: 'nouvelle' }],
      ['translator', 'patch', `${adm}/${ID.draft}`, { slug: 'autre' }],
      ['translator', 'patch', `${adm}/${ID.draft}/status`, { status: 'review' }],
      ['translator', 'put', `${adm}/${ID.draft}/translations/fr`, { title: 'Texte de référence' }],
      ['translator', 'delete', `${adm}/${ID.draft}`],
      ['editor', 'patch', `${adm}/${ID.draft}/status`, { status: 'published' }],
      ['editor', 'patch', `${adm}/${ID.draft}/status`, { status: 'published', publishedAt: inDays(7) }],
      ['editor', 'patch', `${adm}/${ID.recent}/status`, { status: 'published', publishedAt: inDays(7) }],
      ['editor', 'patch', `${adm}/${ID.recent}/status`, { status: 'draft' }],
      ['editor', 'patch', `${adm}/${ID.scheduled}/status`, { status: 'review' }],
      ['editor', 'delete', `${adm}/${ID.draft}`],
    ] as const)('%s : %s %s → 403', async (user, method, url, send?: object) => {
      const res = await http()[method](url).set('Authorization', await as(user)).send(send).expect(403);
      expect(res.body.message).toBe('Accès refusé');
      expect(db.rows('audit_logs')).toHaveLength(0);
      expect(newsRow(ID.recent)).toMatchObject({ status: 'published', published_at: RECENT });
      expect(newsRow(ID.draft)).toMatchObject({ status: 'draft' });
    });

    it.each([
      ['post', adm, { slug: 'x', status: 'published' }],
      ['post', adm, { slug: 'x', published_at: RECENT }],
      ['post', adm, { slug: 'x', publishedAt: RECENT }],
      ['post', adm, { slug: 'x', owner_id: 'p-admin' }],
      ['post', adm, { slug: 'Pas Un Slug' }],
      ['post', adm, { slug: 'x', coverId: 'pas-un-uuid' }],
      ['patch', `${adm}/${ID.draft}`, { status: 'published' }],
      ['patch', `${adm}/${ID.draft}`, { publishedAt: RECENT }],
      ['patch', `${adm}/${ID.draft}`, { slug: null }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'online' }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'archived', publishedAt: RECENT }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'published', publishedAt: '2026-03-02' }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'published', publishedAt: '2026-03-02T09:00:00' }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'published', publishedAt: 'demain' }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'published', publishedAt: '1999-12-31T23:00:00Z' }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'published', publishedAt: inDays(400) }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'published', published_at: RECENT }],
      ['put', `${adm}/${ID.draft}/translations/xx`, { title: 'T' }],
      ['put', `${adm}/${ID.draft}/translations/ht`, { title: '   ' }],
      ['put', `${adm}/${ID.draft}/translations/ht`, { title: 'T', summary: 'x'.repeat(401) }],
      ['put', `${adm}/${ID.draft}/translations/ht`, { title: 'T', body: 'x'.repeat(20001) }],
      ['put', `${adm}/${ID.draft}/translations/ht`, { title: 'T', seoTitle: 'x'.repeat(71) }],
      ['put', `${adm}/${ID.draft}/translations/ht`, { title: 'T', news_id: ID.recent }],
      ['get', `${adm}?limit=51`],
      ['get', `${adm}?status=online`],
      ['get', `${adm}/pas-un-uuid`],
      ['delete', `${adm}/pas-un-uuid`],
    ] as const)('admin : %s %s avec un champ interdit ou invalide → 400', async (method, url, send?: object) => {
      await http()[method](url).set('Authorization', await as('admin')).send(send).expect(400);
      expect(db.rows('audit_logs')).toHaveLength(0);
      expect(newsRow(ID.draft)).toMatchObject({ status: 'draft', published_at: null });
    });
  });

  // ---------------------------------------------------------------------------
  describe('administration des actualités', () => {
    it('le traducteur lit la liste (tous statuts, plus récente d’abord, programmation signalée)', async () => {
      const res = await http().get(`${adm}?limit=50`).set('Authorization', await as('translator')).expect(200);
      expect(res.body.data[0].slug).toBe('atelier-formation');
      expect(res.body.meta.total).toBe(6);
      const scheduled = res.body.data.find((n: Row) => n.slug === 'annonce-programmee');
      expect(scheduled).toMatchObject({ status: 'published', publishedAt: FUTURE, scheduled: true });
      expect(res.body.data.find((n: Row) => n.slug === 'atelier-formation').scheduled).toBe(false);
      expect(JSON.stringify(res.body)).not.toContain('owner_id');
    });

    it('éditeur : crée en brouillon et rédige (corps assaini) ; l’Administrateur publie (couverture rendue publique)', async () => {
      const editor = await as('editor');
      const created = await http().post(adm).set('Authorization', editor).send({ slug: 'journee-sante', coverId: MEDIA.imageFree }).expect(201);
      expect(created.body).toMatchObject({ slug: 'journee-sante', status: 'draft', publishedAt: null, coverId: MEDIA.imageFree });
      const id = created.body.id as string;

      const translated = await http()
        .put(`${adm}/${id}/translations/fr`)
        .set('Authorization', editor)
        .send({
          title: '  Journée de la santé  ',
          summary: ' Programme de la journée ',
          body: '<p>Ok</p><script>alert(1)</script><img src=x onerror="alert(1)"><a href="javascript:alert(1)">lien</a>',
          seoTitle: '',
        })
        .expect(200);
      const fr = translated.body.translations[0];
      expect(fr).toMatchObject({ locale: 'fr', title: 'Journée de la santé', summary: 'Programme de la journée', seoTitle: null });
      expect(fr.body).toContain('<p>Ok</p>');
      expect(fr.body).not.toMatch(/script|onerror|javascript:/i);

      const before = Date.now();
      const published = await http().patch(`${adm}/${id}/status`).set('Authorization', await as('admin')).send({ status: 'published' }).expect(200);
      expect(published.body.status).toBe('published');
      expect(Date.parse(published.body.publishedAt)).toBeGreaterThanOrEqual(before - 1000);
      expect(mediaRow(MEDIA.imageFree).bucket).toBe('public-site-media');
      expect(storage.has('public-site-media', 'images/n3.jpg')).toBe(true);
      expect(actions()).toEqual(['news.create', 'news.translate', 'media.move', 'news.status']);
      expect(db.rows('audit_logs').at(-1)).toMatchObject({ actor_id: 'p-admin', metadata: { from: 'draft', to: 'published' } });
      expect(JSON.stringify(db.rows('audit_logs'))).not.toContain('Journée');

      const page = await http().get(`${pub}/journee-sante?locale=fr`).expect(200);
      expect(page.body.cover.url).toContain('/public-site-media/images/n3.jpg');
    });

    it('l’Administrateur programme : invisible du public jusqu’à la date, signalée dans la liste', async () => {
      const date = inDays(10);
      const res = await http().patch(`${adm}/${ID.draft}/status`).set('Authorization', await as('admin')).send({ status: 'published', publishedAt: date }).expect(200);
      expect(res.body).toMatchObject({ status: 'published', publishedAt: date, scheduled: true });
      expect(db.rows('audit_logs').at(-1)).toMatchObject({ action: 'news.status', metadata: { from: 'draft', to: 'published', publishedAt: date } });
      await http().get(`${pub}/brouillon-secret`).expect(404);
      const list = await http().get(`${pub}?limit=50`).expect(200);
      expect(list.body.data.map((n: Row) => n.slug)).not.toContain('brouillon-secret');
      // La couverture d'une actualité programmée est déjà publique (limite connue, threat-model M15).
      expect(mediaRow(MEDIA.coverDraft).bucket).toBe('public-site-media');
    });

    it('date passée choisie : parution datée du jour indiqué ; fuseau converti en UTC', async () => {
      const res = await http()
        .patch(`${adm}/${ID.draft}/status`)
        .set('Authorization', await as('admin'))
        .send({ status: 'published', publishedAt: '2025-06-01T10:00:00-04:00' })
        .expect(200);
      expect(res.body.publishedAt).toBe('2025-06-01T14:00:00.000Z');
      const list = await http().get(`${pub}?locale=fr`).expect(200);
      expect(list.body.data.map((n: Row) => n.slug)).toEqual(['atelier-formation', 'lancement-du-site', 'brouillon-secret']);
    });

    it('changer la date d’une actualité publiée (Administrateur) ; même date : rien n’est écrit', async () => {
      const admin = await as('admin');
      await http().patch(`${adm}/${ID.scheduled}/status`).set('Authorization', admin).send({ status: 'published', publishedAt: FUTURE.replace('.000', '') }).expect(400);
      const date = inDays(3);
      const res = await http().patch(`${adm}/${ID.recent}/status`).set('Authorization', admin).send({ status: 'published', publishedAt: date }).expect(200);
      expect(res.body).toMatchObject({ publishedAt: date, scheduled: true });
      expect(db.rows('audit_logs').at(-1)).toMatchObject({ action: 'news.reschedule', metadata: { from: RECENT, to: date } });
      await http().get(`${pub}/atelier-formation`).expect(404);

      db.rows('audit_logs').length = 0;
      await http().patch(`${adm}/${ID.recent}/status`).set('Authorization', admin).send({ status: 'published', publishedAt: date }).expect(200);
      await http().patch(`${adm}/${ID.recent}/status`).set('Authorization', admin).send({ status: 'published' }).expect(200);
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it('publier exige le texte français (409) et une couverture image, sans rien déplacer', async () => {
      const admin = await as('admin');
      await http().patch(`${adm}/${ID.noFr}/status`).set('Authorization', admin).send({ status: 'published' }).expect(409);
      newsRow(ID.draft)!.cover_id = MEDIA.pdfFree;
      await http().patch(`${adm}/${ID.draft}/status`).set('Authorization', admin).send({ status: 'published' }).expect(409);
      expect(mediaRow(MEDIA.pdfFree).bucket).toBe('private-editorial');
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it('échec du stockage à la publication : 500 générique, statut et couverture inchangés', async () => {
      storage.failNext.add('move');
      const res = await http().patch(`${adm}/${ID.draft}/status`).set('Authorization', await as('admin')).send({ status: 'published' }).expect(500);
      expect(JSON.stringify(res.body)).not.toMatch(/storage|bucket|supabase/i);
      expect(res.body.requestId).toBeDefined();
      expect(newsRow(ID.draft)!.status).toBe('draft');
      expect(mediaRow(MEDIA.coverDraft).bucket).toBe('private-editorial');
    });

    it('échec du statut après déplacement : la couverture revient dans le bucket privé', async () => {
      const original = db.resolve;
      let writes = 0;
      db.resolve = (query) => (query.table === 'news' && query.op === 'update' && writes++ === 0
        ? { data: null, error: { code: 'XX000', message: 'interne' } }
        : original(query));
      await http().patch(`${adm}/${ID.draft}/status`).set('Authorization', await as('admin')).send({ status: 'published' }).expect(500);
      expect(newsRow(ID.draft)!.status).toBe('draft');
      expect(mediaRow(MEDIA.coverDraft).bucket).toBe('private-editorial');
      expect(storage.has('private-editorial', 'images/n2.png')).toBe(true);
    });

    it('l’Éditeur archive : la couverture revient dans le bucket privé, la fiche publique disparaît', async () => {
      await http().patch(`${adm}/${ID.recent}/status`).set('Authorization', await as('editor')).send({ status: 'archived' }).expect(200);
      expect(newsRow(ID.recent)!.status).toBe('archived');
      expect(mediaRow(MEDIA.coverPublic).bucket).toBe('private-editorial');
      await http().get(`${pub}/atelier-formation`).expect(404);
      expect(actions()).toEqual(['news.status', 'media.move']);
    });

    it('une couverture encore utilisée par une publication publiée reste publique', async () => {
      db.rows('publications').push({ id: 'p1', slug: 'p', status: 'published', cover_id: MEDIA.coverPublic, pdf_id: null });
      await http().patch(`${adm}/${ID.recent}/status`).set('Authorization', await as('admin')).send({ status: 'draft' }).expect(200);
      expect(mediaRow(MEDIA.coverPublic).bucket).toBe('public-site-media');
    });

    it('changer la couverture d’une actualité en ligne → 409 ; média absent ou PDF → 409', async () => {
      const editor = await as('editor');
      await http().patch(`${adm}/${ID.recent}`).set('Authorization', editor).send({ coverId: MEDIA.imageFree }).expect(409);
      await http().patch(`${adm}/${ID.recent}`).set('Authorization', editor).send({ coverId: null }).expect(409);
      expect(newsRow(ID.recent)!.cover_id).toBe(MEDIA.coverPublic);
      await http().patch(`${adm}/${ID.draft}`).set('Authorization', editor).send({ coverId: UNKNOWN_ID }).expect(409);
      await http().patch(`${adm}/${ID.draft}`).set('Authorization', editor).send({ coverId: MEDIA.pdfFree }).expect(409);
      await http().patch(`${adm}/${ID.draft}`).set('Authorization', editor).send({ coverId: null }).expect(200);
      expect(newsRow(ID.draft)!.cover_id).toBeNull();
    });

    it('slug déjà utilisé → 409 sans détail SQL ; id inconnu → 404', async () => {
      const editor = await as('editor');
      const res = await http().patch(`${adm}/${ID.draft}`).set('Authorization', editor).send({ slug: 'atelier-formation' }).expect(409);
      expect(JSON.stringify(res.body)).not.toMatch(/duplicate|constraint|unique/i);
      await http().get(`${adm}/${UNKNOWN_ID}`).set('Authorization', editor).expect(404);
      await http().patch(`${adm}/${UNKNOWN_ID}/status`).set('Authorization', await as('admin')).send({ status: 'archived' }).expect(404);
    });

    it('le traducteur traduit en créole, en espagnol et en anglais', async () => {
      const translator = await as('translator');
      for (const locale of ['ht', 'es', 'en']) {
        await http().put(`${adm}/${ID.draft}/translations/${locale}`).set('Authorization', translator).send({ title: `Titre ${locale}` }).expect(200);
      }
      expect(actions()).toEqual(['news.translate', 'news.translate', 'news.translate']);
      expect(db.rows('audit_logs')[0].metadata).toEqual({ locale: 'ht', fields: ['title'] });
    });

    it('suppression : Administrateur seul, et seulement une actualité jamais publiée (sinon 409, archiver)', async () => {
      const admin = await as('admin');
      await http().delete(`${adm}/${ID.recent}`).set('Authorization', admin).expect(409);
      await http().delete(`${adm}/${ID.archived}`).set('Authorization', admin).expect(409);
      await http().delete(`${adm}/${ID.draft}`).set('Authorization', admin).expect(204);
      expect(newsRow(ID.draft)).toBeUndefined();
      expect(actions()).toEqual(['news.delete']);
      await http().delete(`${adm}/${ID.draft}`).set('Authorization', admin).expect(404);
    });

    it('échec du journal d’audit : 500 générique, sans détail', async () => {
      db.failNext.add('audit_logs');
      const res = await http().post(adm).set('Authorization', await as('editor')).send({ slug: 'audit-ko' }).expect(500);
      expect(JSON.stringify(res.body)).not.toMatch(/relation|secret|violates/);
    });
  });
});
