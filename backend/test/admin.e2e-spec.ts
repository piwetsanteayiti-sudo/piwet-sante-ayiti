import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { FakeAuthAdmin } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M7 Administration (e2e) :
 *   1. matrice rôle × action sur TOUTES les routes /admin/* (refus 403 pour
 *      chaque rôle non listé par matrice-permissions.md, passage du guard
 *      pour chaque rôle listé, 401 sans jeton ou compte inactif) ;
 *   2. double authentification obligatoire pour l'Administrateur ;
 *   3. routes ajoutées en M7 : tableau de bord, traductions manquantes,
 *      navigation, paramètres, comptes, journal d'audit ; recherche et tri
 *      des listes.
 * Base, stockage et Supabase Auth en mémoire ; les fonctions SQL de 0009
 * sont vérifiées à part sur PostgreSQL.
 */

const USERS = {
  admin: '00000000-0000-4000-8000-00000000000a',
  admin2: '00000000-0000-4000-8000-00000000000b',
  editor: '00000000-0000-4000-8000-00000000000e',
  translator: '00000000-0000-4000-8000-00000000000f',
  inactive: '00000000-0000-4000-8000-000000000001',
};
type User = keyof typeof USERS;
type Role = 'translator' | 'editor' | 'admin';

const P = {
  admin: '10000000-0000-4000-8000-00000000000a',
  admin2: '10000000-0000-4000-8000-00000000000b',
  editor: '10000000-0000-4000-8000-00000000000e',
  translator: '10000000-0000-4000-8000-00000000000f',
  inactive: '10000000-0000-4000-8000-000000000001',
};

const NAV = {
  home: '20000000-0000-4000-8000-000000000001',
  about: '20000000-0000-4000-8000-000000000002',
  aboutChild: '20000000-0000-4000-8000-000000000003',
  draft: '20000000-0000-4000-8000-000000000004',
  archived: '20000000-0000-4000-8000-000000000005',
};

const UNKNOWN_ID = '99999999-0000-4000-8000-000000000000';
const OLD = '2026-01-10T09:00:00.000Z';
const EMAILS = ['admin.un@exemple.org', 'admin.deux@exemple.org', 'edit_eur@exemple.org', 'trad@exemple.org', 'ancien@exemple.org'];

const profile = (id: string, user_id: string, role: Role, extra: Row = {}): Row => ({
  id,
  user_id,
  role,
  is_active: true,
  display_name: null,
  created_at: OLD,
  updated_at: OLD,
  ...extra,
});

const nav = (id: string, route: string | null, status: string, extra: Row = {}): Row => ({
  id,
  parent_id: null,
  route,
  sort_order: 0,
  visible: true,
  status,
  created_at: OLD,
  updated_at: OLD,
  ...extra,
});

function seed(): Record<string, Row[]> {
  return {
    admin_profiles: [
      profile(P.admin, USERS.admin, 'admin', { display_name: 'Admin Un', created_at: '2026-01-01T00:00:00.000Z' }),
      profile(P.admin2, USERS.admin2, 'admin', { created_at: '2026-01-02T00:00:00.000Z' }),
      profile(P.editor, USERS.editor, 'editor', { display_name: 'Éditrice', created_at: '2026-01-03T00:00:00.000Z' }),
      profile(P.translator, USERS.translator, 'translator', { created_at: '2026-01-04T00:00:00.000Z' }),
      profile(P.inactive, USERS.inactive, 'admin', { is_active: false, created_at: '2026-01-05T00:00:00.000Z' }),
    ],
    auth_users: [
      { id: USERS.admin, email: EMAILS[0], last_sign_in_at: '2026-12-20T08:00:00.000Z' },
      { id: USERS.admin2, email: EMAILS[1], last_sign_in_at: null },
      { id: USERS.editor, email: EMAILS[2], last_sign_in_at: null },
      { id: USERS.translator, email: EMAILS[3], last_sign_in_at: null },
      { id: USERS.inactive, email: EMAILS[4], last_sign_in_at: null },
    ],
    mfa_factors: [{ user_id: USERS.admin, status: 'verified' }, { user_id: USERS.admin2, status: 'unverified' }],
    audit_logs: [
      { id: 'a0000000-0000-4000-8000-000000000001', actor_id: P.editor, action: 'pages.update', resource: 'pages', resource_id: null, metadata: { fields: ['slug'] }, created_at: '2026-11-01T10:00:00.000Z' },
      { id: 'a0000000-0000-4000-8000-000000000002', actor_id: P.admin, action: 'news.status', resource: 'news', resource_id: null, metadata: { from: 'draft', to: 'published' }, created_at: '2026-12-01T10:00:00.000Z' },
      { id: 'a0000000-0000-4000-8000-000000000003', actor_id: null, action: 'audit.purge', resource: 'audit_logs', resource_id: null, metadata: { deleted: 0 }, created_at: '2026-12-10T10:00:00.000Z' },
    ],
    navigation_items: [
      nav(NAV.home, '/', 'published', { sort_order: 1 }),
      nav(NAV.about, null, 'published', { sort_order: 2 }),
      nav(NAV.aboutChild, '/a-propos', 'published', { parent_id: NAV.about, sort_order: 1 }),
      nav(NAV.draft, '/brouillon', 'draft', { sort_order: 3 }),
      nav(NAV.archived, '/ancien', 'archived', { sort_order: 4 }),
    ],
    navigation_translations: [
      ...['ht', 'fr', 'es', 'en'].map((locale) => ({ item_id: NAV.home, locale, label: `Accueil ${locale}`, updated_at: OLD })),
      { item_id: NAV.about, locale: 'fr', label: 'À propos', updated_at: OLD },
      { item_id: NAV.aboutChild, locale: 'fr', label: 'Qui sommes-nous', updated_at: OLD },
      { item_id: NAV.draft, locale: 'ht', label: 'Bouyon', updated_at: OLD },
    ],
    site_settings: [
      {
        id: '30000000-0000-4000-8000-000000000001',
        singleton: true,
        site_name: 'PIWÈT SANTE AYITI',
        default_locale: 'ht',
        email: 'piwetsanteayiti@gmail.com',
        phones: ['+(509) 33 84 6346'],
        updated_at: OLD,
      },
    ],
    social_links: ['facebook', 'instagram', 'x', 'tiktok', 'linkedin'].map((network, i) => ({
      id: `40000000-0000-4000-8000-00000000000${i}`,
      network,
      url: null,
      sort_order: i,
      visible: false,
      updated_at: OLD,
    })),
    pages: [
      { id: '50000000-0000-4000-8000-000000000001', slug: 'accueil', page_type: 'home', sort_order: 2, status: 'published', published_at: OLD, updated_at: '2026-02-01T00:00:00.000Z' },
      { id: '50000000-0000-4000-8000-000000000002', slug: 'gouvernance', page_type: 'standard', sort_order: 1, status: 'draft', published_at: null, updated_at: '2026-03-01T00:00:00.000Z' },
      { id: '50000000-0000-4000-8000-000000000003', slug: 'nature-juridique', page_type: 'standard', sort_order: 3, status: 'archived', published_at: OLD, updated_at: '2026-01-01T00:00:00.000Z' },
    ],
    page_translations: [
      ...['ht', 'fr', 'es', 'en'].map((locale) => ({ page_id: '50000000-0000-4000-8000-000000000001', locale, title: 'Accueil' })),
      { page_id: '50000000-0000-4000-8000-000000000002', locale: 'fr', title: 'Gouvernance' },
    ],
    news: [
      { id: '60000000-0000-4000-8000-000000000001', slug: 'atelier', cover_id: null, status: 'published', published_at: '2026-03-02T09:00:00.000Z', created_at: OLD, updated_at: OLD },
      { id: '60000000-0000-4000-8000-000000000002', slug: 'lancement', cover_id: null, status: 'published', published_at: '2026-01-02T09:00:00.000Z', created_at: OLD, updated_at: OLD },
    ],
    news_translations: [
      { news_id: '60000000-0000-4000-8000-000000000001', locale: 'fr', title: 'Atelier' },
      { news_id: '60000000-0000-4000-8000-000000000002', locale: 'fr', title: 'Lancement' },
    ],
    contact_messages: [
      { id: '70000000-0000-4000-8000-000000000001', status: 'new' },
      { id: '70000000-0000-4000-8000-000000000002', status: 'new' },
      { id: '70000000-0000-4000-8000-000000000003', status: 'handled' },
    ],
    publications: [],
    media_assets: [],
    expertise_domains: [],
    services: [],
    founder_profile: [],
    institution_values: [],
    governance_bodies: [],
    partnership_types: [],
    partnership_axes: [],
  };
}

// -----------------------------------------------------------------------------
// Matrice rôle × action : chaque route /admin/* et les rôles que
// matrice-permissions.md y autorise. Les corps sont volontairement vides ou
// les identifiants inconnus : pour un rôle autorisé, on vérifie seulement que
// le guard laisse passer (ni 401, ni 403, ni 5xx) ; le comportement de chaque
// route est testé dans le fichier e2e de son module.
// -----------------------------------------------------------------------------
const ALL: Role[] = ['translator', 'editor', 'admin'];
const EA: Role[] = ['editor', 'admin'];
const A: Role[] = ['admin'];
const U = UNKNOWN_ID;

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
type MatrixRow = [method: Method, path: string, allowed: Role[]];

const editorial = (base: string, create: Role[], status: Role[]): MatrixRow[] => [
  ['get', base, ALL],
  ['get', `${base}/${U}`, ALL],
  ['post', base, create],
  ['patch', `${base}/${U}`, EA],
  ['put', `${base}/${U}/translations/ht`, ALL],
  ['patch', `${base}/${U}/status`, status],
];

const MATRIX: MatrixRow[] = [
  ['get', '/admin/me', ALL],
  // Double authentification du compte connecté (« Mon compte ») : tous les rôles.
  ['get', '/admin/me/mfa', ALL],
  ['post', '/admin/me/mfa/recovery-codes', ALL],
  ['post', '/admin/me/mfa/recovery', ALL],
  ['post', '/admin/me/mfa/totp/rotate', ALL],
  ['get', '/admin/dashboard', ALL],
  ['get', '/admin/translations', ALL],
  ...editorial('/admin/pages', EA, EA),
  ['get', '/admin/about', ALL],
  ...editorial('/admin/about/values', A, EA).slice(1),
  ...editorial('/admin/about/governance', A, EA).slice(1),
  ['get', '/admin/navigation', ALL],
  ['get', `/admin/navigation/${U}`, ALL],
  ['post', '/admin/navigation', A],
  ['patch', `/admin/navigation/${U}`, A],
  ['put', `/admin/navigation/${U}/translations/ht`, ALL],
  ['patch', `/admin/navigation/${U}/status`, A],
  ...editorial('/admin/expertise', A, EA),
  ...editorial('/admin/services', A, EA),
  ['get', '/admin/founder', ALL],
  ['patch', '/admin/founder', EA],
  ['put', '/admin/founder/translations/ht', ALL],
  ['patch', '/admin/founder/status', A],
  ...editorial('/admin/publications', EA, EA),
  ...editorial('/admin/news', EA, EA),
  ...editorial('/admin/partnerships/types', EA, EA),
  ...editorial('/admin/partnerships/axes', EA, EA),
  ['post', '/admin/media', EA],
  ['get', '/admin/media', ALL],
  ['get', `/admin/media/${U}`, ALL],
  ['patch', `/admin/media/${U}`, EA],
  ['delete', `/admin/media/${U}`, A],
  ['get', '/admin/contact-messages', A],
  ['get', `/admin/contact-messages/${U}`, A],
  ['patch', `/admin/contact-messages/${U}`, A],
  ['delete', `/admin/contact-messages/${U}`, A],
  // Infolettre (M8) : Administrateur seul.
  ['get', '/admin/newsletter', A],
  ['get', '/admin/newsletter/export', A],
  ['post', `/admin/newsletter/${U}/unsubscribe`, A],
  ['delete', `/admin/newsletter/${U}`, A],
  ['get', '/admin/settings', A],
  ['patch', '/admin/settings', A],
  ['patch', '/admin/settings/social-links/facebook', A],
  ['get', '/admin/users', A],
  ['get', `/admin/users/${U}`, A],
  ['post', '/admin/users', A],
  ['patch', `/admin/users/${U}`, A],
  ['get', '/admin/audit-logs', A],
];

const ROLE_USER: Record<Role, User> = { translator: 'translator', editor: 'editor', admin: 'admin' };

const DENIED = MATRIX.flatMap(([method, path, allowed]) =>
  ALL.filter((role) => !allowed.includes(role)).map((role) => [role, method, path] as const),
);
const GRANTED = MATRIX.flatMap(([method, path, allowed]) => allowed.map((role) => [role, method, path] as const));

describe('Module M7 — Administration (e2e)', () => {
  let app: INestApplication<App>;
  let token: (sub: string, claims?: { aal?: 'aal1' | 'aal2' }) => Promise<string>;
  let resetThrottle: () => void;
  let authAdmin: FakeAuthAdmin;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const call = (method: Method, path: string) => http()[method](`/api/v1${path}`);
  const as = async (user: User, aal: 'aal1' | 'aal2' = 'aal2') => `Bearer ${await token(USERS[user], { aal })}`;
  const audit = () => db.rows('audit_logs').slice(3).map((a) => [a.action, a.resource, a.resource_id, a.metadata]);
  const profileRow = (id: string) => db.rows('admin_profiles').find((p) => p.id === id)!;
  const navRow = (id: string) => db.rows('navigation_items').find((n) => n.id === id)!;

  beforeAll(async () => {
    ({ app, token, resetThrottle, authAdmin } = await createTestApp((query) => db.resolve(query)));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    db = new MemoryDb(seed());
    resetThrottle();
    authAdmin.invites.length = 0;
    authAdmin.updates.length = 0;
    authAdmin.deletes.length = 0;
    authAdmin.existing.clear();
    authAdmin.failNext.clear();
    authAdmin.onInvite = (id, email) => db.rows('auth_users').push({ id, email, last_sign_in_at: null });
  });

  // ---------------------------------------------------------------------------
  describe('matrice rôle × action (matrice-permissions.md)', () => {
    it('couvre chaque route /admin/* de l’application', () => {
      const routes = (app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } })
        .router.stack.filter((layer) => layer.route?.path.startsWith('/api/v1/admin'))
        .flatMap((layer) => Object.keys(layer.route!.methods).map((m) => `${m} ${layer.route!.path}`));
      const covered = MATRIX.map(([m, p]) => `${m} /api/v1${p.replace(U, ':id').replace('/ht', '/:locale').replace('facebook', ':network')}`);
      expect(routes.length).toBeGreaterThan(70);
      expect(routes.filter((r) => !covered.includes(r))).toEqual([]);
    });

    it.each(DENIED)('%s : %s %s → 403', async (role, method, path) => {
      const res = await call(method, path).set('Authorization', await as(ROLE_USER[role])).send({});
      expect(res.status).toBe(403);
      expect(res.body.message).toBe('Accès refusé');
      expect(db.rows('audit_logs')).toHaveLength(3);
    });

    it.each(GRANTED)('%s : %s %s → autorisé par le guard', async (role, method, path) => {
      const res = await call(method, path).set('Authorization', await as(ROLE_USER[role])).send({});
      expect([401, 403]).not.toContain(res.status);
      expect(res.status).toBeLessThan(500);
    });

    it.each(MATRIX.map(([m, p]) => [m, p] as const))('%s %s : 401 sans jeton et pour un compte inactif', async (method, path) => {
      await call(method, path).send({}).expect(401);
      await call(method, path).set('Authorization', await as('inactive')).send({}).expect(401);
    });

    // Routes @MfaOptional : /admin/me et l'utilisation d'un code de secours.
    const MFA_OPTIONAL = ['/admin/me', '/admin/me/mfa/recovery'];
    it.each(MATRIX.filter(([, p, allowed]) => allowed.includes('admin') && !MFA_OPTIONAL.includes(p)).map(([m, p]) => [m, p] as const))(
      'Administrateur sans code MFA (aal1) : %s %s → 403',
      async (method, path) => {
        const res = await call(method, path).set('Authorization', await as('admin', 'aal1')).send({});
        expect(res.status).toBe(403);
        expect(res.body.message).toBe('Double authentification requise');
      },
    );

    it('l’Éditeur et le Traducteur travaillent sans code MFA (aal1)', async () => {
      await call('get', '/admin/pages').set('Authorization', await as('editor', 'aal1')).expect(200);
      await call('get', '/admin/navigation').set('Authorization', await as('translator', 'aal1')).expect(200);
    });
  });

  // ---------------------------------------------------------------------------
  describe('aucune suppression physique des contenus éditoriaux (M7)', () => {
    it.each([
      '/admin/pages',
      '/admin/news',
      '/admin/publications',
      '/admin/navigation',
      '/admin/expertise',
      '/admin/services',
      '/admin/partnerships/types',
      '/admin/partnerships/axes',
      '/admin/about/values',
      '/admin/about/governance',
    ])('DELETE %s/:id n’existe pas (404), même pour l’Administrateur', async (path) => {
      await call('delete', `${path}/${U}`).set('Authorization', await as('admin')).expect(404);
    });

    it('ni suppression de compte ni écriture dans le journal d’audit', async () => {
      const a = await as('admin');
      await call('delete', `/admin/users/${P.editor}`).set('Authorization', a).expect(404);
      await call('post', '/admin/audit-logs').set('Authorization', a).send({ action: 'x' }).expect(404);
      await call('delete', '/admin/audit-logs').set('Authorization', a).expect(404);
      expect(db.rows('admin_profiles')).toHaveLength(5);
      expect(db.rows('audit_logs')).toHaveLength(3);
    });
  });

  // ---------------------------------------------------------------------------
  describe('tableau de bord et traductions manquantes', () => {
    it('compteurs par statut ; messages de contact pour l’Administrateur seulement', async () => {
      const res = await call('get', '/admin/dashboard').set('Authorization', await as('admin')).expect(200);
      expect(res.body.content.pages).toEqual({ draft: 1, review: 0, published: 1, archived: 1, total: 3 });
      expect(res.body.content.news).toMatchObject({ published: 2, total: 2 });
      expect(res.body.content.navigation).toMatchObject({ published: 3, draft: 1, archived: 1, total: 5 });
      expect(res.body.content.publications.total).toBe(0);
      expect(res.body.messages).toEqual({ new: 2, in_progress: 0, handled: 1, archived: 0, total: 3 });
      // Non archivés sans les 4 langues : 1 page, 2 actualités, 3 entrées de menu.
      expect(res.body.translations.incomplete).toBe(6);
      expect(res.body.translations.byResource).toMatchObject({ pages: 1, news: 2, navigation: 3 });

      for (const user of ['editor', 'translator'] as const) {
        const other = await call('get', '/admin/dashboard').set('Authorization', await as(user)).expect(200);
        expect(other.body.messages).toBeUndefined();
        expect(other.body.translations.incomplete).toBe(6);
      }
    });

    it('liste paginée des traductions manquantes, filtrable par type de contenu', async () => {
      const t = await as('translator');
      const all = await call('get', '/admin/translations?limit=2').set('Authorization', t).expect(200);
      expect(all.body.meta).toEqual({ page: 1, limit: 2, total: 6, totalPages: 3 });
      const navOnly = await call('get', '/admin/translations?resource=navigation').set('Authorization', t).expect(200);
      expect(navOnly.body.data).toEqual(
        expect.arrayContaining([
          { resource: 'navigation', id: NAV.draft, ref: '/brouillon', status: 'draft', missing: ['fr', 'es', 'en'] },
          { resource: 'navigation', id: NAV.about, ref: null, status: 'published', missing: ['ht', 'es', 'en'] },
        ]),
      );
      expect(navOnly.body.data.some((g: Row) => g.id === NAV.archived)).toBe(false);
    });

    it.each(['/admin/translations?resource=inconnue', '/admin/translations?limit=51', '/admin/translations?page=0'])(
      'GET %s → 400',
      async (path) => {
        await call('get', path).set('Authorization', await as('editor')).expect(400);
      },
    );
  });

  // ---------------------------------------------------------------------------
  describe('recherche et tri des listes d’administration', () => {
    it('recherche dans le slug, sans distinction de casse, caractères spéciaux littéraux', async () => {
      const e = await as('editor');
      const res = await call('get', '/admin/pages?q=GOUV').set('Authorization', e).expect(200);
      expect(res.body.data.map((p: Row) => p.slug)).toEqual(['gouvernance']);
      const none = await call('get', '/admin/pages?q=%25').set('Authorization', e).expect(200);
      expect(none.body.meta.total).toBe(0);
      const route = await call('get', '/admin/navigation?q=propos').set('Authorization', e).expect(200);
      expect(route.body.data.map((n: Row) => n.id)).toEqual([NAV.aboutChild]);
    });

    it('tri sur une colonne autorisée (ordre croissant ou décroissant)', async () => {
      const e = await as('editor');
      const asc = await call('get', '/admin/pages?sort=sort_order').set('Authorization', e).expect(200);
      expect(asc.body.data.map((p: Row) => p.slug)).toEqual(['gouvernance', 'accueil', 'nature-juridique']);
      const desc = await call('get', '/admin/pages?sort=updated_at&order=desc').set('Authorization', e).expect(200);
      expect(desc.body.data.map((p: Row) => p.slug)).toEqual(['gouvernance', 'accueil', 'nature-juridique']);
      const news = await call('get', '/admin/news?sort=published_at&order=asc').set('Authorization', e).expect(200);
      expect(news.body.data.map((n: Row) => n.slug)).toEqual(['lancement', 'atelier']);
    });

    it.each([
      '/admin/news?sort=sort_order',
      '/admin/navigation?sort=published_at',
      '/admin/pages?sort=title',
      '/admin/pages?order=up',
      `/admin/pages?q=${'x'.repeat(101)}`,
    ])('GET %s → 400', async (path) => {
      await call('get', path).set('Authorization', await as('editor')).expect(400);
    });
  });

  // ---------------------------------------------------------------------------
  describe('/admin/navigation', () => {
    it('crée une entrée en brouillon (Administrateur), auditée', async () => {
      const res = await call('post', '/admin/navigation')
        .set('Authorization', await as('admin'))
        .send({ route: '/partenariats', sortOrder: 5, parentId: NAV.about })
        .expect(201);
      expect(res.body).toMatchObject({ route: '/partenariats', parentId: NAV.about, sortOrder: 5, status: 'draft', visible: true });
      expect(audit()).toEqual([['navigation.create', 'navigation', res.body.id, { fields: ['parent_id', 'route', 'sort_order'] }]]);
    });

    it('menu à deux niveaux : parent inconnu, archivé, de second niveau, ou soi-même → 409', async () => {
      const a = await as('admin');
      for (const parentId of [UNKNOWN_ID, NAV.archived, NAV.aboutChild]) {
        await call('post', '/admin/navigation').set('Authorization', a).send({ route: '/x', parentId }).expect(409);
      }
      await call('patch', `/admin/navigation/${NAV.draft}`).set('Authorization', a).send({ parentId: NAV.draft }).expect(409);
      // Une entrée qui a des sous-menus ne peut pas descendre d'un niveau.
      await call('patch', `/admin/navigation/${NAV.about}`).set('Authorization', a).send({ parentId: NAV.home }).expect(409);
      await call('patch', `/admin/navigation/${NAV.draft}`).set('Authorization', a).send({ parentId: NAV.about }).expect(200);
      expect(navRow(NAV.draft).parent_id).toBe(NAV.about);
    });

    it('route en double → 409 sans détail SQL ; route invalide, statut ou id dans le corps → 400', async () => {
      const a = await as('admin');
      const dup = await call('post', '/admin/navigation').set('Authorization', a).send({ route: '/a-propos' }).expect(409);
      expect(JSON.stringify(dup.body)).not.toMatch(/duplicate|constraint/);
      for (const body of [
        { route: 'sans-barre' },
        { route: '/Majuscule' },
        { route: 'javascript:alert(1)' },
        { route: '/x', status: 'published' },
        { route: '/x', id: UNKNOWN_ID },
        { route: '/x', visible: 'oui' },
        { parentId: 'pas-un-uuid' },
      ]) {
        await call('post', '/admin/navigation').set('Authorization', a).send(body).expect(400);
      }
      expect(audit()).toEqual([]);
    });

    it('traduction du libellé : Traducteur hors français, Éditeur en français', async () => {
      const ht = await call('put', `/admin/navigation/${NAV.draft}/translations/es`)
        .set('Authorization', await as('translator'))
        .send({ label: '  Borrador  ' })
        .expect(200);
      expect(ht.body.translations).toContainEqual(expect.objectContaining({ locale: 'es', label: 'Borrador' }));
      await call('put', `/admin/navigation/${NAV.draft}/translations/fr`).set('Authorization', await as('translator')).send({ label: 'Brouillon' }).expect(403);
      await call('put', `/admin/navigation/${NAV.draft}/translations/fr`).set('Authorization', await as('editor')).send({ label: 'Brouillon' }).expect(200);
      await call('put', `/admin/navigation/${NAV.draft}/translations/ht`).set('Authorization', await as('editor')).send({ label: '   ' }).expect(400);
      await call('put', `/admin/navigation/${NAV.draft}/translations/ht`).set('Authorization', await as('editor')).send({ label: 'x'.repeat(81) }).expect(400);
      expect(audit().map(([action]) => action)).toEqual(['navigation.translate', 'navigation.translate']);
    });

    it('publier exige le libellé français ; aucune date de publication écrite', async () => {
      const a = await as('admin');
      await call('patch', `/admin/navigation/${NAV.draft}/status`).set('Authorization', a).send({ status: 'published' }).expect(409);
      db.rows('navigation_translations').push({ item_id: NAV.draft, locale: 'fr', label: 'Brouillon' });
      await call('patch', `/admin/navigation/${NAV.draft}/status`).set('Authorization', a).send({ status: 'published' }).expect(200);
      expect(navRow(NAV.draft).status).toBe('published');
      expect('published_at' in navRow(NAV.draft)).toBe(false);
      expect(audit()).toEqual([['navigation.status', 'navigation', NAV.draft, { from: 'draft', to: 'published' }]]);
    });

    it('retirer un menu dont des sous-menus sont publiés → 409 ; après eux, accepté', async () => {
      const a = await as('admin');
      await call('patch', `/admin/navigation/${NAV.about}/status`).set('Authorization', a).send({ status: 'archived' }).expect(409);
      await call('patch', `/admin/navigation/${NAV.aboutChild}/status`).set('Authorization', a).send({ status: 'archived' }).expect(200);
      await call('patch', `/admin/navigation/${NAV.about}/status`).set('Authorization', a).send({ status: 'archived' }).expect(200);
    });

    it('404 pour une entrée inconnue', async () => {
      const a = await as('admin');
      await call('get', `/admin/navigation/${U}`).set('Authorization', a).expect(404);
      await call('patch', `/admin/navigation/${U}`).set('Authorization', a).send({ sortOrder: 1 }).expect(404);
      await call('put', `/admin/navigation/${U}/translations/ht`).set('Authorization', a).send({ label: 'L' }).expect(404);
      await call('patch', `/admin/navigation/${U}/status`).set('Authorization', a).send({ status: 'review' }).expect(404);
    });
  });

  // ---------------------------------------------------------------------------
  describe('/admin/settings', () => {
    it('lit les paramètres et les cinq réseaux', async () => {
      const res = await call('get', '/admin/settings').set('Authorization', await as('admin')).expect(200);
      expect(res.body).toMatchObject({ siteName: 'PIWÈT SANTE AYITI', defaultLocale: 'ht', phones: ['+(509) 33 84 6346'] });
      expect(res.body.socialLinks.map((l: Row) => l.network)).toEqual(['facebook', 'instagram', 'x', 'tiktok', 'linkedin']);
      expect(res.body.id).toBeUndefined();
    });

    it('modifie les champs fournis ; l’audit ne garde que leurs noms', async () => {
      const res = await call('patch', '/admin/settings')
        .set('Authorization', await as('admin'))
        .send({ email: '  Contact@Piwet.HT ', defaultLocale: 'fr', phones: ['+509 33 84 6346', '+1 (912) 915-1830'] })
        .expect(200);
      expect(res.body).toMatchObject({ email: 'contact@piwet.ht', defaultLocale: 'fr' });
      expect(audit()).toEqual([
        ['settings.update', 'site_settings', '30000000-0000-4000-8000-000000000001', { fields: ['default_locale', 'email', 'phones'] }],
      ]);
      expect(JSON.stringify(db.rows('audit_logs'))).not.toContain('contact@piwet.ht');
    });

    it.each([
      { email: 'pas-une-adresse' },
      { phones: ['+509 1', '2', '3', '4', '5', '6'] },
      { phones: ['<script>'] },
      { siteName: '   ' },
      { siteName: null },
      { defaultLocale: 'de' },
      { singleton: false },
      { updated_at: OLD },
    ])('PATCH /admin/settings %j → 400', async (body) => {
      await call('patch', '/admin/settings').set('Authorization', await as('admin')).send(body).expect(400);
      expect(audit()).toEqual([]);
    });

    it('réseau social : URL https seulement ; visible exige une URL ; retirer l’URL le masque', async () => {
      const a = await as('admin');
      const ok = await call('patch', '/admin/settings/social-links/linkedin')
        .set('Authorization', a)
        .send({ url: 'https://www.linkedin.com/company/piwet', visible: true })
        .expect(200);
      expect(ok.body.socialLinks.find((l: Row) => l.network === 'linkedin')).toMatchObject({ visible: true });
      expect(audit()).toEqual([['social_link.update', 'social_links', '40000000-0000-4000-8000-000000000004', { fields: ['url', 'visible'], network: 'linkedin' }]]);

      for (const url of ['http://linkedin.com/x', 'javascript:alert(1)', 'https://', 'ftp://exemple.org', 'https://exemple.org/a b']) {
        await call('patch', '/admin/settings/social-links/facebook').set('Authorization', a).send({ url }).expect(400);
      }
      await call('patch', '/admin/settings/social-links/facebook').set('Authorization', a).send({ visible: true }).expect(400);
      await call('patch', '/admin/settings/social-links/myspace').set('Authorization', a).send({ visible: false }).expect(400);

      await call('patch', '/admin/settings/social-links/linkedin').set('Authorization', a).send({ url: null }).expect(200);
      expect(db.rows('social_links').find((l) => l.network === 'linkedin')).toMatchObject({ url: null, visible: false });
    });
  });

  // ---------------------------------------------------------------------------
  describe('/admin/users', () => {
    it('liste les comptes : e-mail, rôle, MFA, dernière connexion, compte courant marqué', async () => {
      const res = await call('get', '/admin/users').set('Authorization', await as('admin')).expect(200);
      expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 5, totalPages: 1 });
      expect(res.body.data[0]).toEqual({
        id: P.admin,
        email: EMAILS[0],
        displayName: 'Admin Un',
        role: 'admin',
        isActive: true,
        mfaEnabled: true,
        lastSignInAt: '2026-12-20T08:00:00.000Z',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: OLD,
        isSelf: true,
      });
      expect(res.body.data[1]).toMatchObject({ id: P.admin2, mfaEnabled: false, isSelf: false });
      expect(JSON.stringify(res.body)).not.toMatch(/user_id|userId/);
    });

    it('recherche (e-mail ou nom, « _ » littéral) et pagination', async () => {
      const a = await as('admin');
      const byEmail = await call('get', '/admin/users?q=edit_').set('Authorization', a).expect(200);
      expect(byEmail.body.data.map((u: Row) => u.id)).toEqual([P.editor]);
      const byName = await call('get', '/admin/users?q=admin%20un').set('Authorization', a).expect(200);
      expect(byName.body.data.map((u: Row) => u.id)).toEqual([P.admin]);
      const underscore = await call('get', '/admin/users?q=_').set('Authorization', a).expect(200);
      expect(underscore.body.data.map((u: Row) => u.id)).toEqual([P.editor]);
      const page = await call('get', '/admin/users?page=2&limit=2').set('Authorization', a).expect(200);
      expect(page.body.data.map((u: Row) => u.id)).toEqual([P.editor, P.translator]);
      await call('get', `/admin/users/${U}`).set('Authorization', a).expect(404);
      await call('get', '/admin/users?limit=51').set('Authorization', a).expect(400);
    });

    it('invitation : Supabase Auth envoie le lien vers /admin, le profil est créé, l’audit ne contient pas l’e-mail', async () => {
      const res = await call('post', '/admin/users')
        .set('Authorization', await as('admin'))
        .send({ email: '  Nouvelle.Editrice@Exemple.org ', role: 'editor', displayName: 'Nouvelle' })
        .expect(201);
      expect(authAdmin.invites).toEqual([
        { email: 'nouvelle.editrice@exemple.org', redirectTo: 'http://localhost:5173/admin', id: expect.any(String) },
      ]);
      expect(res.body).toMatchObject({ email: 'nouvelle.editrice@exemple.org', role: 'editor', isActive: true, displayName: 'Nouvelle' });
      expect(audit()).toEqual([['user.invite', 'admin_profiles', res.body.id, { to: 'editor' }]]);
      expect(JSON.stringify(db.rows('audit_logs'))).not.toContain('exemple.org');
    });

    it('adresse déjà enregistrée → 409, aucun profil', async () => {
      authAdmin.existing.add('deja@exemple.org');
      await call('post', '/admin/users').set('Authorization', await as('admin')).send({ email: 'deja@exemple.org', role: 'translator' }).expect(409);
      expect(db.rows('admin_profiles')).toHaveLength(5);
      expect(audit()).toEqual([]);
    });

    it('échec de Supabase Auth → 500 générique ; échec du profil → compte Auth supprimé', async () => {
      const a = await as('admin');
      authAdmin.failNext.add('invite');
      const res = await call('post', '/admin/users').set('Authorization', a).send({ email: 'x@exemple.org', role: 'editor' }).expect(500);
      expect(JSON.stringify(res.body)).not.toMatch(/auth indisponible/);
      expect(db.rows('admin_profiles')).toHaveLength(5);

      authAdmin.onInvite = () => db.failNext.add('admin_profiles');
      await call('post', '/admin/users').set('Authorization', a).send({ email: 'y@exemple.org', role: 'editor' }).expect(500);
      expect(authAdmin.deletes).toEqual([authAdmin.invites.at(-1)!.id]);
      expect(audit()).toEqual([]);
    });

    it.each([
      { email: 'pas-une-adresse', role: 'editor' },
      { email: 'x@exemple.org', role: 'superadmin' },
      { email: 'x@exemple.org' },
      { email: 'x@exemple.org', role: 'editor', isActive: false },
      { email: 'x@exemple.org', role: 'editor', user_id: USERS.admin },
      { email: 'x@exemple.org', role: 'editor', displayName: '  ' },
    ])('POST /admin/users %j → 400', async (body) => {
      await call('post', '/admin/users').set('Authorization', await as('admin')).send(body).expect(400);
      expect(authAdmin.invites).toEqual([]);
    });

    it('changement de rôle d’un autre compte, audité (de → vers)', async () => {
      const res = await call('patch', `/admin/users/${P.editor}`).set('Authorization', await as('admin')).send({ role: 'translator' }).expect(200);
      expect(res.body.role).toBe('translator');
      expect(audit()).toEqual([['user.role_change', 'admin_profiles', P.editor, { from: 'editor', to: 'translator' }]]);
    });

    it('personne ne change son propre rôle ni ne se désactive ; son nom, oui', async () => {
      const a = await as('admin');
      for (const body of [{ role: 'editor' }, { isActive: false }]) {
        const res = await call('patch', `/admin/users/${P.admin}`).set('Authorization', a).send(body).expect(403);
        expect(res.body.message).toMatch(/propre rôle/);
      }
      expect(profileRow(P.admin)).toMatchObject({ role: 'admin', is_active: true });
      await call('patch', `/admin/users/${P.admin}`).set('Authorization', a).send({ displayName: 'Directrice' }).expect(200);
      expect(audit()).toEqual([['user.update', 'admin_profiles', P.admin, { fields: ['display_name'] }]]);
    });

    it('désactiver bloque le compte Supabase Auth ; le jeton du compte est refusé (401) ; réactiver le débloque', async () => {
      const a = await as('admin');
      await call('patch', `/admin/users/${P.editor}`).set('Authorization', a).send({ isActive: false }).expect(200);
      expect(authAdmin.updates).toEqual([{ id: USERS.editor, attributes: { ban_duration: '876000h' } }]);
      await call('get', '/admin/me').set('Authorization', await as('editor')).expect(401);
      await call('patch', `/admin/users/${P.editor}`).set('Authorization', a).send({ isActive: true }).expect(200);
      expect(authAdmin.updates.at(-1)).toEqual({ id: USERS.editor, attributes: { ban_duration: 'none' } });
      await call('get', '/admin/me').set('Authorization', await as('editor')).expect(200);
      expect(audit().map(([action]) => action)).toEqual(['user.deactivate', 'user.reactivate']);
    });

    it('échec du blocage Supabase Auth → 500, le profil reste actif, rien n’est audité', async () => {
      authAdmin.failNext.add('update');
      await call('patch', `/admin/users/${P.editor}`).set('Authorization', await as('admin')).send({ isActive: false }).expect(500);
      expect(profileRow(P.editor).is_active).toBe(true);
      expect(audit()).toEqual([]);
    });

    it('rétrograder un autre Administrateur reste possible tant qu’un Administrateur actif demeure', async () => {
      await call('patch', `/admin/users/${P.admin2}`).set('Authorization', await as('admin')).send({ role: 'editor' }).expect(200);
      expect(profileRow(P.admin2).role).toBe('editor');
    });

    it.each([{ role: 'root' }, { isActive: 'non' }, { email: 'autre@exemple.org' }, { user_id: USERS.admin }, { displayName: '' }])(
      'PATCH /admin/users/:id %j → 400',
      async (body) => {
        await call('patch', `/admin/users/${P.editor}`).set('Authorization', await as('admin')).send(body).expect(400);
        expect(audit()).toEqual([]);
      },
    );
  });

  // ---------------------------------------------------------------------------
  describe('/admin/audit-logs (lecture seule)', () => {
    it('du plus récent au plus ancien, avec le nom de l’auteur (jamais l’e-mail)', async () => {
      const res = await call('get', '/admin/audit-logs').set('Authorization', await as('admin')).expect(200);
      expect(res.body.data.map((l: Row) => l.action)).toEqual(['audit.purge', 'news.status', 'pages.update']);
      expect(res.body.data[0].actor).toBeNull();
      expect(res.body.data[1].actor).toEqual({ id: P.admin, displayName: 'Admin Un' });
      expect(res.body.data[2]).toMatchObject({ resource: 'pages', metadata: { fields: ['slug'] }, actor: { id: P.editor, displayName: 'Éditrice' } });
      expect(JSON.stringify(res.body)).not.toMatch(/@exemple\.org/);
    });

    it('filtres : action, ressource, auteur, période', async () => {
      const a = await as('admin');
      const byAction = await call('get', '/admin/audit-logs?action=news.status').set('Authorization', a).expect(200);
      expect(byAction.body.data.map((l: Row) => l.action)).toEqual(['news.status']);
      const byActor = await call('get', `/admin/audit-logs?actorId=${P.editor}`).set('Authorization', a).expect(200);
      expect(byActor.body.data.map((l: Row) => l.action)).toEqual(['pages.update']);
      const byResource = await call('get', '/admin/audit-logs?resource=audit_logs').set('Authorization', a).expect(200);
      expect(byResource.body.meta.total).toBe(1);
      const period = await call('get', '/admin/audit-logs?from=2026-11-15T00:00:00Z&to=2026-12-05T00:00:00%2B00:00').set('Authorization', a).expect(200);
      expect(period.body.data.map((l: Row) => l.action)).toEqual(['news.status']);
    });

    it.each([
      '/admin/audit-logs?action=News.Status',
      "/admin/audit-logs?action=x');drop",
      '/admin/audit-logs?resource=a.b',
      '/admin/audit-logs?actorId=moi',
      '/admin/audit-logs?from=2026-11-15',
      '/admin/audit-logs?from=2026-11-15T00:00:00',
      '/admin/audit-logs?limit=51',
      '/admin/audit-logs?metadata=x',
    ])('GET %s → 400', async (path) => {
      await call('get', path).set('Authorization', await as('admin')).expect(400);
    });
  });
});
