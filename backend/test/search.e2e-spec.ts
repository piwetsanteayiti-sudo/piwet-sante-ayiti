import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { FakeResult, RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M6 Recherche globale : GET /search sur une base en mémoire. La
 * fonction SQL search_site (racines, accents, classement, droits) est testée
 * à part sur PostgreSQL ; ici on vérifie les règles de l'API : DTO, statut
 * publié, colonnes renvoyées, relecture de défense, débit et erreurs.
 */

const PAST = '2026-02-01T09:00:00.000Z';
const RECENT = '2026-03-02T09:00:00.000Z';
const FUTURE = '2999-01-01T00:00:00.000Z';

/** Textes non publiés, programmés, archivés ou sans route : jamais renvoyés. */
const HIDDEN_TEXTS = ['Santé brouillon', 'Santé programmée', 'Santé archivée', 'Santé page standard', 'Santé domaine caché'];

const content = (id: string, slug: string, status: string, published_at: string | null, extra: Row = {}): Row => ({
  id,
  slug,
  status,
  published_at,
  created_at: PAST,
  updated_at: PAST,
  ...extra,
});

function seed(): Record<string, Row[]> {
  return {
    admin_profiles: [],
    pages: [
      content('pg-home', 'accueil', 'published', PAST, { page_type: 'home' }),
      content('pg-mission', 'mission', 'published', PAST, { page_type: 'about_section' }),
      content('pg-standard', 'page-libre', 'published', PAST, { page_type: 'standard' }),
      content('pg-draft', 'gouvernance', 'draft', null, { page_type: 'about_section' }),
    ],
    page_translations: [
      { page_id: 'pg-home', locale: 'fr', title: 'La connaissance pour transformer la santé', summary: null, body: null },
      { page_id: 'pg-home', locale: 'ht', title: 'Konesans pou transfòme sante', summary: null, body: null },
      { page_id: 'pg-mission', locale: 'fr', title: 'Notre mission', summary: 'Renforcer le système de santé haïtien.', body: null },
      { page_id: 'pg-standard', locale: 'fr', title: 'Santé page standard', summary: null, body: null },
      { page_id: 'pg-draft', locale: 'fr', title: 'Santé brouillon', summary: null, body: null },
    ],
    expertise_domains: [
      content('ex-pub', 'sante-publique', 'published', PAST),
      content('ex-hidden', 'domaine-cache', 'archived', PAST),
    ],
    expertise_translations: [
      { domain_id: 'ex-pub', locale: 'fr', name: 'Santé publique', short_description: 'Épidémiologie et prévention.', description: null },
      { domain_id: 'ex-pub', locale: 'ht', name: 'Sante piblik', short_description: 'Epidemyoloji ak prevansyon.', description: null },
      { domain_id: 'ex-hidden', locale: 'fr', name: 'Santé domaine caché', short_description: null, description: null },
    ],
    services: [content('sv-1', 'recherche-et-etudes', 'published', PAST)],
    service_translations: [
      { service_id: 'sv-1', locale: 'fr', title: 'Recherche et études', short_description: null, description: '<p>Études en santé &amp; société</p>' },
    ],
    publications: [
      content('pu-1', 'vaccination-artibonite', 'published', RECENT, {
        type: 'study',
        authors: 'Marie-Ève Désir',
        keywords: ['épidémiologie', 'Artibonite'],
      }),
      content('pu-future', 'publication-future', 'published', FUTURE, { type: 'study', authors: 'X', keywords: [] }),
      content('pu-draft', 'publication-brouillon', 'draft', null, { type: 'study', authors: 'Y', keywords: [] }),
    ],
    publication_translations: [
      {
        publication_id: 'pu-1',
        locale: 'fr',
        title: 'Couverture vaccinale et santé des enfants',
        summary: null,
        description: `<p>Les <strong>vaccins</strong> &amp; la santé : ${'analyse détaillée '.repeat(20)}</p>`,
      },
      { publication_id: 'pu-future', locale: 'fr', title: 'Santé programmée', summary: null, description: null },
      { publication_id: 'pu-draft', locale: 'fr', title: 'Santé brouillon', summary: null, description: null },
    ],
    news: [
      content('nw-1', 'atelier-qualite', 'published', PAST),
      content('nw-archived', 'ancienne-annonce', 'archived', PAST),
    ],
    news_translations: [
      { news_id: 'nw-1', locale: 'fr', title: 'Atelier qualité des soins', summary: 'Un atelier sur la santé.', body: null },
      { news_id: 'nw-archived', locale: 'fr', title: 'Santé archivée', summary: null, body: null },
    ],
  };
}

describe('Module M6 — Recherche globale (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let resetThrottle: () => void;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const url = '/api/v1/search';
  const rpcCalls = () => queries.filter((q) => q.op === 'rpc' && q.table === 'search_site');

  beforeAll(async () => {
    ({ app, queries, resetThrottle } = await createTestApp((query) => db.resolve(query)));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    db = new MemoryDb(seed());
    queries.length = 0;
    resetThrottle();
  });

  // ---------------------------------------------------------------------------
  describe('résultats', () => {
    it('est publique et renvoie type, slug, titre et extrait, sans champ interne', async () => {
      const res = await http().get(`${url}?q=vaccinale&locale=fr`).expect(200);
      expect(res.body.data).toHaveLength(1);
      const [result] = res.body.data;
      expect(Object.keys(result).sort()).toEqual(['excerpt', 'fallback', 'locale', 'slug', 'title', 'type']);
      expect(result).toMatchObject({
        type: 'publication',
        slug: 'vaccination-artibonite',
        title: 'Couverture vaccinale et santé des enfants',
        locale: 'fr',
        fallback: false,
      });
      expect(JSON.stringify(res.body)).not.toMatch(/"id"|status|owner_id|published_at|pu-1/);
    });

    it('cherche dans les 5 types, ignore accents et casse, et compte par type', async () => {
      const accent = await http().get(`${url}?q=santé&locale=fr`).expect(200);
      const plain = await http().get(`${url}?q=SANTE&locale=fr`).expect(200);
      expect(plain.body.data).toEqual(accent.body.data);
      expect(accent.body.counts).toEqual({ page: 2, expertise: 1, service: 1, publication: 1, news: 1 });
      expect(accent.body.meta).toEqual({ page: 1, limit: 10, total: 6, totalPages: 1 });
      const home = accent.body.data.find((r: Row) => r.type === 'page' && r.slug === 'accueil');
      expect(home.pageType).toBe('home');
      expect(accent.body.data.find((r: Row) => r.slug === 'mission').pageType).toBe('about_section');
    });

    it('ne renvoie jamais un brouillon, un contenu programmé, une archive ni une page sans route', async () => {
      const res = await http().get(`${url}?q=sante&locale=fr&limit=20`).expect(200);
      const body = JSON.stringify(res.body);
      for (const hidden of HIDDEN_TEXTS) expect(body).not.toContain(hidden);
      expect(body).not.toMatch(/page-libre|gouvernance|domaine-cache|publication-future|publication-brouillon|ancienne-annonce/);
    });

    it('relit chaque destination avec status published, published_at <= now et les seuls types de page à route', async () => {
      await http().get(`${url}?q=sante&locale=fr`).expect(200);
      const confirms = queries.filter((q) => q.op === 'select');
      expect(confirms.map((q) => q.table).sort()).toEqual(['expertise_domains', 'news', 'pages', 'publications', 'services']);
      for (const q of confirms) {
        expect(q.columns).toBe('slug');
        expect(q.filters).toContainEqual(['eq', 'status', 'published']);
        expect(q.filters.some(([op, col]) => op === 'lte' && col === 'published_at')).toBe(true);
      }
      const pages = confirms.find((q) => q.table === 'pages')!;
      expect(pages.inFilters).toContainEqual(['page_type', ['home', 'about', 'about_section']]);
    });

    it('écarte une ligne inattendue de search_site (non publiée, type ou slug invalide) sans rien divulguer', async () => {
      const original = db.resolve;
      db.resolve = (q: RecordedQuery): FakeResult =>
        q.table === 'search_site'
          ? {
              data: {
                total: 4,
                counts: { page: 1, publication: 3, inconnu: 9 },
                results: [
                  { type: 'publication', slug: 'publication-brouillon', locale: 'fr', title: 'Santé brouillon', excerpt: '' },
                  { type: 'membre', slug: 'x', locale: 'fr', title: 'Type inconnu', excerpt: '' },
                  { type: 'publication', slug: '../admin', locale: 'fr', title: 'Slug piégé', excerpt: '' },
                  { type: 'page', slug: 'accueil', pageType: 'standard', locale: 'fr', title: 'Type de page refusé', excerpt: '' },
                  { type: 'publication', slug: 'vaccination-artibonite', locale: 'fr', title: 'Valide', excerpt: 'ok', id: 'pu-1', status: 'published' },
                ],
              },
              error: null,
            }
          : original(q);
      const res = await http().get(`${url}?q=sante&locale=fr`).expect(200);
      expect(res.body.data).toEqual([
        { type: 'publication', slug: 'vaccination-artibonite', title: 'Valide', excerpt: 'ok', locale: 'fr', fallback: false },
      ]);
      expect(res.body.counts).toEqual({ page: 1, expertise: 0, service: 0, publication: 3, news: 0 });
    });

    it('respecte la langue active, avec repli sur le français signalé', async () => {
      const ht = await http().get(`${url}?q=sante&locale=ht&type=expertise`).expect(200);
      expect(ht.body.data[0]).toMatchObject({ slug: 'sante-publique', title: 'Sante piblik', locale: 'ht', fallback: false });
      const es = await http().get(`${url}?q=sante&locale=es&type=expertise`).expect(200);
      expect(es.body.data[0]).toMatchObject({ slug: 'sante-publique', title: 'Santé publique', locale: 'fr', fallback: true });
      const byDefault = await http().get(`${url}?q=sante&type=expertise`).expect(200);
      expect(byDefault.body.data[0].locale).toBe('ht');
      expect(rpcCalls().at(-1)!.payload!.p_locale).toBe('ht');
    });

    it('cherche aussi les auteurs et les mots-clés des publications', async () => {
      const author = await http().get(`${url}?q=desir&locale=fr`).expect(200);
      expect(author.body.data.map((r: Row) => r.slug)).toEqual(['vaccination-artibonite']);
      const keyword = await http().get(`${url}?q=artibonite&locale=fr`).expect(200);
      expect(keyword.body.data.map((r: Row) => r.slug)).toEqual(['vaccination-artibonite']);
    });

    it('filtre par type sans changer les compteurs, et pagine (limit ≤ 20)', async () => {
      const res = await http().get(`${url}?q=sante&locale=fr&type=page`).expect(200);
      expect(res.body.data.every((r: Row) => r.type === 'page')).toBe(true);
      expect(res.body.meta.total).toBe(2);
      expect(res.body.counts.news).toBe(1);
      const second = await http().get(`${url}?q=sante&locale=fr&limit=4&page=2`).expect(200);
      expect(second.body.data).toHaveLength(2);
      expect(second.body.meta).toEqual({ page: 2, limit: 4, total: 6, totalPages: 2 });
      expect(rpcCalls().at(-1)!.payload).toEqual({ p_q: 'sante', p_locale: 'fr', p_type: null, p_limit: 4, p_offset: 4 });
    });

    it('renvoie un extrait en texte brut : entités décodées, balises absentes, 200 caractères au plus', async () => {
      const res = await http().get(`${url}?q=vaccinale&locale=fr`).expect(200);
      const { excerpt } = res.body.data[0];
      expect(excerpt.startsWith('Les vaccins & la santé : analyse détaillée')).toBe(true);
      expect(excerpt).not.toMatch(/[<>]|&amp;/);
      expect(excerpt.length).toBeLessThanOrEqual(200);
      expect(excerpt.endsWith('…')).toBe(true);
      const service = await http().get(`${url}?q=societe&locale=fr`).expect(200);
      expect(service.body.data[0].excerpt).toBe('Études en santé & société');
    });

    it('renvoie une liste vide (et des compteurs à zéro) quand rien ne correspond', async () => {
      const res = await http().get(`${url}?q=paludisme&locale=fr`).expect(200);
      expect(res.body).toEqual({
        data: [],
        meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
        counts: { page: 0, expertise: 0, service: 0, publication: 0, news: 0 },
      });
    });
  });

  // ---------------------------------------------------------------------------
  describe('validation et sécurité', () => {
    it.each([
      ['q absent', ''],
      ['q d’un caractère', '?q=a'],
      ['q fait de blancs', '?q=%20%20%20'],
      ['q de 101 caractères', `?q=${'x'.repeat(101)}`],
      ['q répété (tableau)', '?q=sante&q=soins'],
      ['caractère de contrôle (NUL)', '?q=sa%00nte'],
      ['type inconnu', '?q=sante&type=membre'],
      ['langue inconnue', '?q=sante&locale=de'],
      ['limit au-delà de 20', '?q=sante&limit=21'],
      ['page 0', '?q=sante&page=0'],
      ['page au-delà de 1000', '?q=sante&page=1001'],
      ['paramètre inconnu', '?q=sante&status=draft'],
    ])('refuse %s (400) sans appeler la base', async (_label, query) => {
      await http().get(`${url}${query}`).expect(400);
      expect(rpcCalls()).toHaveLength(0);
    });

    it('normalise les blancs de q et accepte 100 caractères', async () => {
      await http().get(`${url}?q=${encodeURIComponent('  santé \t  publique ')}`).expect(200);
      expect(rpcCalls()[0].payload!.p_q).toBe('santé publique');
      await http().get(`${url}?q=${'x'.repeat(100)}`).expect(200);
    });

    it.each(["'; drop table pages; --", '%_\\', 'vacc:* & !b | (', '<script>alert(1)</script>', '-sante'])(
      'transmet une saisie piégée telle quelle, comme paramètre typé (%s)',
      async (q) => {
        const res = await http().get(`${url}?q=${encodeURIComponent(q)}&locale=fr`).expect(200);
        expect(rpcCalls()[0].payload!.p_q).toBe(q);
        expect(res.body.data).toEqual([]);
        expect(db.rows('pages')).toHaveLength(4);
      },
    );

    it('limite le débit à 30 recherches par minute (429 ensuite)', async () => {
      for (let i = 0; i < 30; i++) await http().get(`${url}?q=sante`).expect(200);
      await http().get(`${url}?q=sante`).expect(429);
    });

    it('masque une erreur de la base derrière un 500 générique avec requestId', async () => {
      db.failNext.add('search_site');
      const res = await http().get(`${url}?q=sante`).expect(500);
      expect(JSON.stringify(res.body)).not.toMatch(/relation|secret|search_site|sante/i);
      expect(res.body.requestId).toBeDefined();
    });
  });
});
