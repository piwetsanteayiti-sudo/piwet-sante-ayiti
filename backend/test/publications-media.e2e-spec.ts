import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { FakeStorage, RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M3 Publications : catalogue public (/publications), administration
 * (/admin/publications) et médias (/admin/media), sur une base et un
 * stockage en mémoire. Les contraintes SQL de 0006 sont vérifiées à part,
 * sur PostgreSQL ; ici on vérifie les règles de l'API.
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

const ID = {
  published: '70000000-0000-4000-8000-000000000001',
  older: '70000000-0000-4000-8000-000000000002',
  draft: '70000000-0000-4000-8000-000000000003',
  future: '70000000-0000-4000-8000-000000000004',
  noPdf: '70000000-0000-4000-8000-000000000005',
};
const MEDIA = {
  pdfPublic: '80000000-0000-4000-8000-000000000001',
  coverPublic: '80000000-0000-4000-8000-000000000002',
  pdfOlder: '80000000-0000-4000-8000-000000000003',
  pdfDraft: '80000000-0000-4000-8000-000000000004',
  coverDraft: '80000000-0000-4000-8000-000000000005',
  pdfFree: '80000000-0000-4000-8000-000000000006',
  imageFree: '80000000-0000-4000-8000-000000000007',
};

/** Textes en brouillon ou à venir : jamais dans une réponse publique. */
const HIDDEN_TEXTS = ['Étude brouillon', 'Étude future'];

const media = (id: string, bucket: string, path: string, mime_type: string, extra: Row = {}): Row => ({
  id,
  bucket,
  path,
  mime_type,
  original_name: path.split('/')[1],
  size_bytes: 1000,
  alt_text: null,
  owner_id: 'p-editor',
  created_at: PAST,
  updated_at: PAST,
  ...extra,
});

const publication = (id: string, slug: string, type: string, date: string, status: string, published_at: string | null, files: Row): Row => ({
  id,
  slug,
  type,
  publication_date: date,
  authors: 'Équipe PIWÈT',
  keywords: ['santé publique'],
  doi: null,
  license: 'CC BY 4.0',
  cover_id: null,
  pdf_id: null,
  status,
  published_at,
  created_at: PAST,
  updated_at: PAST,
  ...files,
});

const tr = (publication_id: string, locale: string, title: string, extra: Row = {}): Row => ({
  publication_id,
  locale,
  title,
  summary: `${title} : résumé`,
  description: null,
  seo_title: null,
  seo_description: null,
  updated_at: PAST,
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
    expertise_domains: [],
    founder_profile: [],
    media_assets: [
      media(MEDIA.pdfPublic, 'public-publications', 'documents/a1.pdf', 'application/pdf', { size_bytes: 245000 }),
      media(MEDIA.coverPublic, 'public-site-media', 'images/c1.webp', 'image/webp', { alt_text: 'Couverture' }),
      media(MEDIA.pdfOlder, 'public-publications', 'documents/a2.pdf', 'application/pdf'),
      media(MEDIA.pdfDraft, 'private-editorial', 'documents/d1.pdf', 'application/pdf'),
      media(MEDIA.coverDraft, 'private-editorial', 'images/d1.png', 'image/png'),
      media(MEDIA.pdfFree, 'private-editorial', 'documents/f1.pdf', 'application/pdf'),
      media(MEDIA.imageFree, 'private-editorial', 'images/f1.jpg', 'image/jpeg'),
    ],
    publications: [
      publication(ID.older, 'etude-2024', 'study', '2024-06-01', 'published', PAST, { pdf_id: MEDIA.pdfOlder, keywords: ['nutrition'] }),
      publication(ID.published, 'rapport-artibonite', 'technical-report', '2025-03-15', 'published', PAST, {
        pdf_id: MEDIA.pdfPublic,
        cover_id: MEDIA.coverPublic,
        doi: '10.1234/piwet.2025',
        keywords: ['choléra', 'Artibonite'],
      }),
      publication(ID.draft, 'etude-brouillon', 'study', '2025-05-01', 'draft', null, { pdf_id: MEDIA.pdfDraft, cover_id: MEDIA.coverDraft }),
      publication(ID.future, 'etude-future', 'policy-brief', '2025-07-01', 'published', FUTURE, { pdf_id: MEDIA.pdfOlder }),
      publication(ID.noPdf, 'sans-pdf', 'guide-tool', '2025-01-01', 'draft', null, {}),
    ],
    publication_translations: [
      tr(ID.published, 'fr', 'Rapport sur l’État de santé en Artibonite', {
        description: '<p>Rapport détaillé</p>',
        seo_title: 'Rapport Artibonite | PIWÈT',
      }),
      tr(ID.published, 'ht', 'Rapò sou sante nan Latibonit'),
      tr(ID.older, 'fr', 'Étude 2024'),
      tr(ID.draft, 'fr', 'Étude brouillon'),
      tr(ID.future, 'fr', 'Étude future'),
      tr(ID.noPdf, 'fr', 'Guide sans PDF'),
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

// Fichiers de test : la signature suffit à l'API, le reste est du remplissage.
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF', 'latin1');
const PDF_JS = Buffer.from('%PDF-1.7\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj', 'latin1');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
const HTML = Buffer.from('<!DOCTYPE html><script>alert(1)</script>');

describe('Module M3 — Publications et médias (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let storage: FakeStorage;
  let token: (sub: string) => Promise<string>;
  let resetThrottle: () => void;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const as = async (user: keyof typeof USERS) => `Bearer ${await token(USERS[user])}`;
  const pub = '/api/v1/publications';
  const adm = '/api/v1/admin/publications';
  const med = '/api/v1/admin/media';
  const mediaRow = (id: string) => db.rows('media_assets').find((m) => m.id === id)!;
  const pubRow = (id: string) => db.rows('publications').find((p) => p.id === id)!;
  const actions = () => db.rows('audit_logs').map((a) => a.action);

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
    // Compteurs de débit remis à zéro : chaque test part d'une fenêtre vide.
    resetThrottle();
  });

  // ---------------------------------------------------------------------------
  describe('GET /publications', () => {
    it('ne liste que le publié, du plus récent au plus ancien, avec facettes et pagination', async () => {
      const res = await http().get(`${pub}?locale=fr`).expect(200);
      expect(res.body.data.map((p: Row) => p.slug)).toEqual(['rapport-artibonite', 'etude-2024']);
      expect(res.body.meta).toEqual({ page: 1, limit: 6, total: 2, totalPages: 1 });
      expect(res.body.facets.total).toBe(2);
      expect(res.body.facets.categories).toContainEqual({ value: 'technical-report', total: 1 });
      expect(res.body.facets.categories).toContainEqual({ value: 'policy-brief', total: 0 });
      expect(res.body.facets.years).toEqual([
        { value: 2025, total: 1 },
        { value: 2024, total: 1 },
      ]);
    });

    it('renvoie une carte sans champ interne, avec les URL publiques des fichiers', async () => {
      const res = await http().get(`${pub}?locale=fr`).expect(200);
      expect(res.body.data[0]).toEqual({
        slug: 'rapport-artibonite',
        type: 'technical-report',
        publicationDate: '2025-03-15',
        authors: 'Équipe PIWÈT',
        title: 'Rapport sur l’État de santé en Artibonite',
        summary: 'Rapport sur l’État de santé en Artibonite : résumé',
        cover: { url: 'https://projet-de-test.supabase.co/storage/v1/object/public/public-site-media/images/c1.webp', alt: 'Couverture' },
        pdf: { url: 'https://projet-de-test.supabase.co/storage/v1/object/public/public-publications/documents/a1.pdf', sizeBytes: 245000 },
        locale: 'fr',
        fallback: false,
      });
      const detail = queries.find((q) => q.table === 'publications')!;
      expect(detail.filters).toContainEqual(['eq', 'status', 'published']);
      expect(detail.filters.some(([op, col]) => op === 'lte' && col === 'published_at')).toBe(true);
      expect(detail.columns).not.toMatch(/\*|status|owner_id|published_at/);
      const mediaQuery = queries.find((q) => q.table === 'media_assets')!;
      expect(mediaQuery.columns).not.toMatch(/\*|owner_id/);
    });

    it('filtre par catégorie, année et recherche libre insensible aux accents', async () => {
      const slugs = async (qs: string) => (await http().get(`${pub}?${qs}`).expect(200)).body.data.map((p: Row) => p.slug);
      expect(await slugs('category=study')).toEqual(['etude-2024']);
      expect(await slugs('category=policy-brief')).toEqual([]);
      expect(await slugs('year=2025')).toEqual(['rapport-artibonite']);
      expect(await slugs('q=etat')).toEqual(['rapport-artibonite']);
      expect(await slugs('q=CHOLERA')).toEqual(['rapport-artibonite']);
      expect(await slugs('q=piwet')).toEqual(['rapport-artibonite', 'etude-2024']);
      expect(await slugs('q=brouillon')).toEqual([]);
      const rpc = queries.find((q) => q.table === 'search_publications' && q.payload?.p_q === 'piwet')!;
      expect(rpc.payload).toEqual({ p_q: 'piwet', p_type: null, p_year: null, p_limit: 6, p_offset: 0 });
    });

    it('pagine, et donne le total même au-delà de la dernière page', async () => {
      const first = await http().get(`${pub}?limit=1&page=2`).expect(200);
      expect(first.body.data.map((p: Row) => p.slug)).toEqual(['etude-2024']);
      const beyond = await http().get(`${pub}?limit=1&page=9`).expect(200);
      expect(beyond.body.data).toEqual([]);
      expect(beyond.body.meta).toEqual({ page: 9, limit: 1, total: 2, totalPages: 2 });
    });

    it('sert la langue demandée, sinon le français avec fallback: true', async () => {
      const res = await http().get(`${pub}?locale=ht`).expect(200);
      expect(res.body.data.map((p: Row) => [p.title, p.locale, p.fallback])).toEqual([
        ['Rapò sou sante nan Latibonit', 'ht', false],
        ['Étude 2024', 'fr', true],
      ]);
    });

    it.each([
      'limit=51',
      'limit=0',
      'page=0',
      'year=abc',
      'year=1800',
      'category=svg',
      'category=study&category=guide-tool',
      `q=${'a'.repeat(101)}`,
      'status=draft',
      'locale=de',
    ])('400 pour ?%s', async (qs) => {
      await http().get(`${pub}?${qs}`).expect(400);
    });

    it('limite le débit du catalogue à 30 requêtes par minute (429 ensuite)', async () => {
      for (let i = 0; i < 30; i++) await http().get(pub).expect(200);
      await http().get(pub).expect(429);
      // La fiche a sa propre limite (globale) : elle reste servie.
      await http().get(`${pub}/rapport-artibonite`).expect(200);
    });

    it('une saisie piégée reste une donnée (aucune requête construite à la main)', async () => {
      const q = "%' or 1=1 --";
      const res = await http().get(pub).query({ q }).expect(200);
      expect(res.body.data).toEqual([]);
      expect(queries.find((x) => x.table === 'search_publications')!.payload!.p_q).toBe(q);
    });
  });

  // ---------------------------------------------------------------------------
  describe('GET /publications/:slug', () => {
    it('renvoie la fiche publiée détaillée', async () => {
      const res = await http().get(`${pub}/rapport-artibonite?locale=en`).expect(200);
      expect(res.body).toMatchObject({
        slug: 'rapport-artibonite',
        title: 'Rapport sur l’État de santé en Artibonite',
        description: '<p>Rapport détaillé</p>',
        keywords: ['choléra', 'Artibonite'],
        doi: '10.1234/piwet.2025',
        license: 'CC BY 4.0',
        seoTitle: 'Rapport Artibonite | PIWÈT',
        seoDescription: null,
        locale: 'fr',
        fallback: true,
      });
      expect(Object.keys(res.body)).not.toEqual(expect.arrayContaining(['id', 'status', 'pdfId', 'ownerId']));
    });

    it('404 pour un brouillon, une publication à venir ou un slug inconnu', async () => {
      for (const slug of ['etude-brouillon', 'etude-future', 'inconnue']) {
        const res = await http().get(`${pub}/${slug}`).expect(404);
        expect(res.body.message).toBe('Contenu introuvable');
      }
    });

    it('n’expose pas un fichier resté privé', async () => {
      mediaRow(MEDIA.pdfOlder).bucket = 'private-editorial';
      const res = await http().get(`${pub}/etude-2024`).expect(200);
      expect(res.body.pdf).toBeNull();
    });

    it('400 pour un slug invalide', async () => {
      await http().get(`${pub}/Mauvais_Slug`).expect(400);
    });
  });

  it('un contenu en brouillon ou à venir n’est jamais renvoyé par l’API publique', async () => {
    const urls = [`${pub}?locale=fr`, `${pub}?q=etude`, `${pub}/etude-brouillon`, `${pub}/etude-future`];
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
      ['post', adm, { slug: 'nouvelle', type: 'study', publicationDate: '2025-01-01', authors: 'X' }],
      ['patch', `${adm}/${ID.draft}`, { authors: 'Y' }],
      ['put', `${adm}/${ID.draft}/translations/ht`, { title: 'Tit' }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'review' }],
      ['get', med],
      ['get', `${med}?kind=pdf`],
      ['get', `${med}/${MEDIA.pdfFree}`],
      ['post', med],
      ['patch', `${med}/${MEDIA.pdfFree}`, { altText: 'Texte' }],
      ['delete', `${med}/${MEDIA.pdfFree}`],
    ];

    it.each(routes)('%s %s sans jeton → 401', async (method, url, send) => {
      await http()[method](url).send(send).expect(401);
    });

    it.each(routes)('%s %s compte inactif → 401', async (method, url, send) => {
      await http()[method](url).set('Authorization', await as('inactive')).send(send).expect(401);
    });

    it.each([
      ['translator', 'post', adm, { slug: 'nouvelle', type: 'study', publicationDate: '2025-01-01', authors: 'X' }],
      ['translator', 'patch', `${adm}/${ID.draft}`, { authors: 'Y' }],
      ['translator', 'patch', `${adm}/${ID.draft}/status`, { status: 'review' }],
      ['translator', 'put', `${adm}/${ID.draft}/translations/fr`, { title: 'Texte de référence' }],
      ['editor', 'patch', `${adm}/${ID.draft}/status`, { status: 'published' }],
      ['editor', 'patch', `${adm}/${ID.published}/status`, { status: 'draft' }],
      ['editor', 'patch', `${adm}/${ID.published}/status`, { status: 'review' }],
      ['translator', 'patch', `${med}/${MEDIA.pdfFree}`, { altText: 'Texte' }],
      ['editor', 'delete', `${med}/${MEDIA.pdfFree}`],
      ['translator', 'delete', `${med}/${MEDIA.pdfFree}`],
    ] as const)('%s : %s %s → 403', async (user, method, url, send?: object) => {
      const res = await http()[method](url).set('Authorization', await as(user)).send(send).expect(403);
      expect(res.body.message).toBe('Accès refusé');
      expect(db.rows('audit_logs')).toHaveLength(0);
      expect(pubRow(ID.published).status).toBe('published');
      expect(pubRow(ID.draft).status).toBe('draft');
    });

    it('traducteur : téléversement → 403, avant toute lecture du fichier', async () => {
      await http().post(med).set('Authorization', await as('translator')).attach('file', PNG, { filename: 'a.png', contentType: 'image/png' }).expect(403);
      expect(storage.objects.size).toBe(7);
    });

    it.each([
      ['post', adm, { slug: 'x', type: 'study', publicationDate: '2025-01-01', authors: 'X', status: 'published' }],
      ['post', adm, { slug: 'x', type: 'study', publicationDate: '2025-01-01', authors: 'X', owner_id: 'p-admin' }],
      ['post', adm, { slug: 'x', type: 'study', publicationDate: '2025-01-01', authors: 'X', published_at: PAST }],
      ['post', adm, { slug: 'x', type: 'livre', publicationDate: '2025-01-01', authors: 'X' }],
      ['post', adm, { slug: 'x', type: 'study', publicationDate: '15/03/2025', authors: 'X' }],
      ['post', adm, { slug: 'x', type: 'study', publicationDate: '2025-01-01', authors: '' }],
      ['post', adm, { slug: 'x', type: 'study', publicationDate: '2025-01-01', authors: 'X', doi: 'javascript:alert(1)' }],
      ['post', adm, { slug: 'x', type: 'study', publicationDate: '2025-01-01', authors: 'X', pdfId: 'pas-un-uuid' }],
      ['post', adm, { slug: 'x', type: 'study', publicationDate: '2025-01-01', authors: 'X', keywords: Array(21).fill('k') }],
      ['patch', `${adm}/${ID.draft}`, { status: 'published' }],
      ['patch', `${adm}/${ID.draft}`, { authors: null }],
      ['patch', `${adm}/${ID.draft}/status`, { status: 'online' }],
      ['put', `${adm}/${ID.draft}/translations/xx`, { title: 'T' }],
      ['put', `${adm}/${ID.draft}/translations/ht`, { title: 'T', publication_id: ID.published }],
      ['patch', `${med}/${MEDIA.pdfFree}`, { altText: 'Texte', bucket: 'public-publications' }],
      ['patch', `${med}/${MEDIA.pdfFree}`, { path: '../../secret' }],
      ['patch', `${med}/${MEDIA.pdfFree}`, { owner_id: 'p-admin' }],
      ['get', `${med}?limit=51`],
      ['get', `${med}?kind=svg`],
      ['get', `${med}?kind=image&bucket=public-site-media`],
      ['get', `${adm}/pas-un-uuid`],
    ] as const)('admin : %s %s avec un champ interdit ou invalide → 400', async (method, url, send?: object) => {
      await http()[method](url).set('Authorization', await as('admin')).send(send).expect(400);
      expect(db.rows('audit_logs')).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  describe('administration des publications', () => {
    it('le traducteur lit la liste (tous statuts, plus récente d’abord)', async () => {
      const res = await http().get(adm).set('Authorization', await as('translator')).expect(200);
      expect(res.body.data.map((p: Row) => p.slug)).toEqual(['etude-future', 'etude-brouillon', 'rapport-artibonite', 'sans-pdf', 'etude-2024']);
      expect(res.body.meta.total).toBe(5);
      expect(JSON.stringify(res.body)).not.toContain('owner_id');
    });

    it('éditeur : crée en brouillon, rédige, puis l’Administrateur publie (fichiers rendus publics)', async () => {
      const editor = await as('editor');
      const created = await http()
        .post(adm)
        .set('Authorization', editor)
        .send({
          slug: 'nouvelle-etude',
          type: 'study',
          publicationDate: '2026-02-01',
          authors: ' Dr A. Pierre ',
          keywords: [' vaccination '],
          pdfId: MEDIA.pdfFree,
          coverId: MEDIA.imageFree,
        })
        .expect(201);
      expect(created.body).toMatchObject({ status: 'draft', publishedAt: null, authors: 'Dr A. Pierre', keywords: ['vaccination'] });
      const id = created.body.id as string;

      await http()
        .put(`${adm}/${id}/translations/fr`)
        .set('Authorization', editor)
        .send({ title: 'Nouvelle étude', description: '<p>Texte</p><script>alert(1)</script><img src=x onerror=alert(1)>' })
        .expect(200);
      expect(db.rows('publication_translations').find((t) => t.publication_id === id)!.description).toBe('<p>Texte</p>');

      const res = await http().patch(`${adm}/${id}/status`).set('Authorization', await as('admin')).send({ status: 'published' }).expect(200);
      expect(res.body.status).toBe('published');
      expect(mediaRow(MEDIA.pdfFree).bucket).toBe('public-publications');
      expect(mediaRow(MEDIA.imageFree).bucket).toBe('public-site-media');
      expect(storage.has('public-publications', 'documents/f1.pdf')).toBe(true);
      expect(storage.has('private-editorial', 'documents/f1.pdf')).toBe(false);
      expect(actions()).toEqual(['publications.create', 'publications.translate', 'media.move', 'media.move', 'publications.status']);
      expect(db.rows('audit_logs').at(-1)).toMatchObject({ actor_id: 'p-admin', metadata: { from: 'draft', to: 'published' } });

      const page = await http().get(`${pub}/nouvelle-etude`).expect(200);
      expect(page.body.pdf.url).toContain('/public-publications/documents/f1.pdf');
    });

    it('publier exige un PDF et le texte français (409), sans rien déplacer', async () => {
      const admin = await as('admin');
      await http().patch(`${adm}/${ID.noPdf}/status`).set('Authorization', admin).send({ status: 'published' }).expect(409);
      db.rows('publication_translations').splice(db.rows('publication_translations').findIndex((t) => t.publication_id === ID.draft), 1);
      await http().patch(`${adm}/${ID.draft}/status`).set('Authorization', admin).send({ status: 'published' }).expect(409);
      expect(mediaRow(MEDIA.pdfDraft).bucket).toBe('private-editorial');
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it('échec du stockage à la publication : 500 générique, statut et fichiers inchangés', async () => {
      storage.failNext.add('move');
      const res = await http().patch(`${adm}/${ID.draft}/status`).set('Authorization', await as('admin')).send({ status: 'published' }).expect(500);
      expect(JSON.stringify(res.body)).not.toMatch(/storage|bucket|supabase/i);
      expect(res.body.requestId).toBeDefined();
      expect(pubRow(ID.draft).status).toBe('draft');
      expect(mediaRow(MEDIA.pdfDraft).bucket).toBe('private-editorial');
      expect(mediaRow(MEDIA.coverDraft).bucket).toBe('private-editorial');
    });

    it('échec du statut après déplacement : les fichiers reviennent dans le bucket privé', async () => {
      // Seule l’écriture du statut échoue (les lectures passent).
      const original = db.resolve;
      let writes = 0;
      db.resolve = (query) => (query.table === 'publications' && query.op === 'update' && writes++ === 0
        ? { data: null, error: { code: 'XX000', message: 'interne' } }
        : original(query));
      await http().patch(`${adm}/${ID.draft}/status`).set('Authorization', await as('admin')).send({ status: 'published' }).expect(500);
      expect(pubRow(ID.draft).status).toBe('draft');
      expect(mediaRow(MEDIA.pdfDraft).bucket).toBe('private-editorial');
      expect(storage.has('private-editorial', 'documents/d1.pdf')).toBe(true);
    });

    it('l’Éditeur archive : les fichiers reviennent dans le bucket privé', async () => {
      await http().patch(`${adm}/${ID.published}/status`).set('Authorization', await as('editor')).send({ status: 'archived' }).expect(200);
      expect(pubRow(ID.published).status).toBe('archived');
      expect(mediaRow(MEDIA.pdfPublic).bucket).toBe('private-editorial');
      expect(mediaRow(MEDIA.coverPublic).bucket).toBe('private-editorial');
      await http().get(`${pub}/rapport-artibonite`).expect(404);
    });

    it('un fichier encore utilisé par une autre publication publiée reste public', async () => {
      pubRow(ID.older).cover_id = MEDIA.coverPublic;
      await http().patch(`${adm}/${ID.published}/status`).set('Authorization', await as('admin')).send({ status: 'draft' }).expect(200);
      expect(mediaRow(MEDIA.pdfPublic).bucket).toBe('private-editorial');
      expect(mediaRow(MEDIA.coverPublic).bucket).toBe('public-site-media');
    });

    it('une couverture encore utilisée par une actualité publiée reste publique', async () => {
      db.rows('news').push({ id: 'n1', slug: 'n', status: 'published', cover_id: MEDIA.coverPublic, published_at: PAST });
      await http().patch(`${adm}/${ID.published}/status`).set('Authorization', await as('admin')).send({ status: 'draft' }).expect(200);
      expect(mediaRow(MEDIA.pdfPublic).bucket).toBe('private-editorial');
      expect(mediaRow(MEDIA.coverPublic).bucket).toBe('public-site-media');
    });

    it('changer le PDF d’une publication en ligne → 409', async () => {
      await http().patch(`${adm}/${ID.published}`).set('Authorization', await as('editor')).send({ pdfId: MEDIA.pdfFree }).expect(409);
      expect(pubRow(ID.published).pdf_id).toBe(MEDIA.pdfPublic);
    });

    it('PDF ou couverture absents ou du mauvais type → 409', async () => {
      const editor = await as('editor');
      await http().patch(`${adm}/${ID.draft}`).set('Authorization', editor).send({ pdfId: UNKNOWN_ID }).expect(409);
      await http().patch(`${adm}/${ID.draft}`).set('Authorization', editor).send({ pdfId: MEDIA.imageFree }).expect(409);
      await http().patch(`${adm}/${ID.draft}`).set('Authorization', editor).send({ coverId: MEDIA.pdfFree }).expect(409);
    });

    it('slug déjà utilisé → 409 ; id inconnu → 404', async () => {
      const editor = await as('editor');
      await http().patch(`${adm}/${ID.draft}`).set('Authorization', editor).send({ slug: 'etude-2024' }).expect(409);
      await http().get(`${adm}/${UNKNOWN_ID}`).set('Authorization', editor).expect(404);
    });

    it('le traducteur traduit en créole', async () => {
      await http().put(`${adm}/${ID.draft}/translations/ht`).set('Authorization', await as('translator')).send({ title: 'Etid' }).expect(200);
      expect(actions()).toEqual(['publications.translate']);
    });
  });

  // ---------------------------------------------------------------------------
  describe('médias', () => {
    const upload = async (file: Buffer, filename: string, contentType: string, status: number) =>
      http().post(med).set('Authorization', await as('editor')).attach('file', file, { filename, contentType }).expect(status);

    it('dépose une image dans le bucket privé avec un nom régénéré', async () => {
      const res = await upload(PNG, '../../Photo équipe.png', 'image/png', 201);
      expect(res.body).toMatchObject({ bucket: 'private-editorial', mimeType: 'image/png', sizeBytes: PNG.length, originalName: 'Photo équipe.png', url: null });
      expect(res.body).not.toHaveProperty('ownerId');
      expect(res.body).not.toHaveProperty('path');
      const row = mediaRow(res.body.id);
      expect(row.path).toMatch(/^images\/[0-9a-f-]{36}\.png$/);
      expect(row.owner_id).toBe('p-editor');
      expect(storage.has('private-editorial', row.path as string)).toBe(true);
      expect(actions()).toEqual(['media.create']);
    });

    it('accepte JPEG (.jpeg) et PDF, avec texte alternatif', async () => {
      const editor = await as('editor');
      const jpeg = await http().post(med).set('Authorization', editor).field('altText', 'Atelier').attach('file', JPEG, { filename: 'a.JPEG', contentType: 'image/jpeg' }).expect(201);
      expect(jpeg.body.altText).toBe('Atelier');
      expect(mediaRow(jpeg.body.id).path).toMatch(/\.jpg$/);
      const pdf = await upload(PDF, 'rapport.pdf', 'application/pdf', 201);
      expect(mediaRow(pdf.body.id).path).toMatch(/^documents\/.+\.pdf$/);
    });

    it.each([
      ['SVG déclaré comme tel', SVG, 'logo.svg', 'image/svg+xml'],
      ['SVG renommé en .png', SVG, 'logo.png', 'image/png'],
      ['HTML déguisé en PDF', HTML, 'rapport.pdf', 'application/pdf'],
      ['PNG avec l’extension .pdf', PNG, 'rapport.pdf', 'application/pdf'],
      ['PNG annoncé en JPEG', PNG, 'photo.jpg', 'image/jpeg'],
      ['PDF avec l’extension .png', PDF, 'image.png', 'image/png'],
      ['double extension', PNG, 'image.png.svg', 'image/png'],
    ])('refuse %s → 415, rien n’est stocké', async (_, file, filename, contentType) => {
      await upload(file, filename, contentType, 415);
      expect(storage.objects.size).toBe(7);
      expect(db.rows('media_assets')).toHaveLength(7);
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it('refuse un PDF contenant un script → 400', async () => {
      await upload(PDF_JS, 'piege.pdf', 'application/pdf', 400);
      expect(storage.objects.size).toBe(7);
    });

    it('refuse une image de plus de 5 Mo et un fichier de plus de 20 Mo → 413', async () => {
      const bigImage = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
      await upload(bigImage, 'grande.png', 'image/png', 413);
      const huge = Buffer.concat([PDF, Buffer.alloc(20 * 1024 * 1024)]);
      await upload(huge, 'enorme.pdf', 'application/pdf', 413);
      expect(storage.objects.size).toBe(7);
    });

    it('sans fichier, deux fichiers ou champ en trop → 400', async () => {
      const editor = await as('editor');
      await http().post(med).set('Authorization', editor).field('altText', 'x').expect(400);
      await http()
        .post(med)
        .set('Authorization', editor)
        .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' })
        .attach('file', PNG, { filename: 'b.png', contentType: 'image/png' })
        .expect(400);
      await http().post(med).set('Authorization', editor).field('bucket', 'public-site-media').attach('file', PNG, { filename: 'a.png', contentType: 'image/png' }).expect(400);
      expect(storage.objects.size).toBe(7);
    });

    it('échec de l’enregistrement de la fiche : le fichier déposé est retiré', async () => {
      db.failNext.add('media_assets');
      await upload(PNG, 'a.png', 'image/png', 500);
      expect(storage.objects.size).toBe(7);
    });

    it('aperçu : URL signée pour un fichier privé, URL publique sinon', async () => {
      const translator = await as('translator');
      const priv = await http().get(`${med}/${MEDIA.pdfFree}`).set('Authorization', translator).expect(200);
      expect(priv.body.url).toBeNull();
      expect(priv.body.previewUrl).toMatch(/\/object\/sign\/private-editorial\/documents\/f1\.pdf\?token=test&expires=300$/);
      const open = await http().get(`${med}/${MEDIA.pdfPublic}`).set('Authorization', translator).expect(200);
      expect(open.body.previewUrl).toBe(open.body.url);
    });

    it('liste paginée, sans propriétaire', async () => {
      const res = await http().get(`${med}?limit=2`).set('Authorization', await as('translator')).expect(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.meta).toMatchObject({ page: 1, limit: 2, total: 7, totalPages: 4 });
      expect(JSON.stringify(res.body)).not.toMatch(/owner|p-editor/);
    });

    it('filtre par catégorie : images ou PDF', async () => {
      const translator = await as('translator');
      const images = await http().get(`${med}?kind=image&limit=50`).set('Authorization', translator).expect(200);
      expect(images.body.data.map((m: Row) => m.mimeType)).toEqual(expect.arrayContaining(['image/webp', 'image/png', 'image/jpeg']));
      expect(images.body.data.every((m: Row) => m.mimeType !== 'application/pdf')).toBe(true);
      expect(images.body.meta.total).toBe(3);
      const pdfs = await http().get(`${med}?kind=pdf&limit=50`).set('Authorization', translator).expect(200);
      expect(pdfs.body.data.every((m: Row) => m.mimeType === 'application/pdf')).toBe(true);
      expect(pdfs.body.meta.total).toBe(4);
    });

    it('liste : nombre d’utilisations et miniature (URL signée pour une image privée, aucune pour un PDF privé)', async () => {
      db.rows('news').push({ id: 'n1', slug: 'n', status: 'draft', cover_id: MEDIA.coverPublic, published_at: null });
      const res = await http().get(`${med}?limit=50`).set('Authorization', await as('translator')).expect(200);
      const item = (id: string) => res.body.data.find((m: Row) => m.id === id);
      expect(item(MEDIA.coverPublic)).toMatchObject({ usageCount: 2, previewUrl: item(MEDIA.coverPublic).url });
      expect(item(MEDIA.pdfOlder).usageCount).toBe(2);
      expect(item(MEDIA.pdfFree)).toMatchObject({ usageCount: 0, previewUrl: null });
      expect(item(MEDIA.imageFree).previewUrl).toMatch(/\/object\/sign\/private-editorial\/images\/f1\.jpg\?token=test&expires=300$/);
      expect(JSON.stringify(res.body)).not.toMatch(/owner|p-editor|"path"/);
    });

    it('liste : un échec des miniatures n’empêche pas la liste', async () => {
      storage.failNext.add('signedUrls');
      const res = await http().get(`${med}?kind=image`).set('Authorization', await as('editor')).expect(200);
      expect(res.body.data.find((m: Row) => m.id === MEDIA.imageFree).previewUrl).toBeNull();
    });

    it('fiche : contenus qui utilisent le média, tous statuts, sans champ interne', async () => {
      db.rows('news').push({ id: 'n1', slug: 'actu-1', status: 'archived', cover_id: MEDIA.coverPublic, published_at: null, owner_id: 'p-editor' });
      db.rows('founder_profile').push({ id: 'f1', status: 'published', portrait_id: MEDIA.coverPublic });
      const res = await http().get(`${med}/${MEDIA.coverPublic}`).set('Authorization', await as('translator')).expect(200);
      expect(res.body.usages).toEqual([
        { resource: 'publications', field: 'cover', id: ID.published, ref: 'rapport-artibonite', status: 'published' },
        { resource: 'news', field: 'cover', id: 'n1', ref: 'actu-1', status: 'archived' },
        { resource: 'founder', field: 'portrait', id: 'f1', ref: null, status: 'published' },
      ]);
      expect(JSON.stringify(res.body)).not.toMatch(/owner|p-editor/);
      const free = await http().get(`${med}/${MEDIA.pdfFree}`).set('Authorization', await as('editor')).expect(200);
      expect(free.body.usages).toEqual([]);
      // Colonnes explicites : jamais de select('*') sur les contenus.
      expect(queries.filter((q) => q.table === 'news').every((q) => q.columns && !q.columns.includes('*'))).toBe(true);
    });

    it('fiche : id inconnu → 404, aucune URL signée générée', async () => {
      await http().get(`${med}/${UNKNOWN_ID}`).set('Authorization', await as('admin')).expect(404);
    });

    it('modifie le texte alternatif (Éditeur)', async () => {
      const res = await http().patch(`${med}/${MEDIA.imageFree}`).set('Authorization', await as('editor')).send({ altText: ' Équipe ' }).expect(200);
      expect(res.body.altText).toBe('Équipe');
      expect(actions()).toEqual(['media.update']);
    });

    it('suppression (Administrateur) : refusée si le média est utilisé (409), sinon fiche et fichier retirés', async () => {
      const admin = await as('admin');
      await http().delete(`${med}/${MEDIA.pdfDraft}`).set('Authorization', admin).expect(409);
      expect(storage.has('private-editorial', 'documents/d1.pdf')).toBe(true);
      await http().delete(`${med}/${MEDIA.pdfFree}`).set('Authorization', admin).expect(204);
      expect(db.rows('media_assets').some((m) => m.id === MEDIA.pdfFree)).toBe(false);
      expect(storage.has('private-editorial', 'documents/f1.pdf')).toBe(false);
      expect(actions()).toEqual(['media.delete']);
      await http().delete(`${med}/${MEDIA.pdfFree}`).set('Authorization', admin).expect(404);
    });
  });
});
