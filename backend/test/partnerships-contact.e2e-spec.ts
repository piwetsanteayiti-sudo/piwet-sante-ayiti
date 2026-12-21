import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';
import { createTestApp } from './support/test-app.js';

/**
 * Module M5 Partenariats & Contact : GET /partnerships, administration des
 * types et des axes (/admin/partnerships/types|axes), POST /contact et
 * administration des messages (/admin/contact-messages), sur une base en
 * mémoire. Les contraintes SQL de 0007 sont testées sur PostgreSQL.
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

const TYPE = {
  first: '70000000-0000-4000-8000-000000000001',
  second: '70000000-0000-4000-8000-000000000002',
  draft: '70000000-0000-4000-8000-000000000003',
  future: '70000000-0000-4000-8000-000000000004',
  unpublished: '70000000-0000-4000-8000-000000000005',
};
const AXIS = {
  first: '71000000-0000-4000-8000-000000000001',
  draft: '71000000-0000-4000-8000-000000000002',
};
const MSG = {
  old: '72000000-0000-4000-8000-000000000001',
  recent: '72000000-0000-4000-8000-000000000002',
};

/** Textes qui ne doivent jamais apparaître dans une réponse publique. */
const HIDDEN_TEXTS = ['Type brouillon', 'Type futur', 'Type dépublié', 'Axe brouillon'];

/** Message valide de POST /contact. */
const VALID_MESSAGE = {
  fullName: '  Marie Joseph  ',
  email: 'marie@exemple.ht',
  organization: 'Ministère de la Santé',
  subject: 'partnership',
  message: 'Nous souhaitons discuter d’un partenariat de recherche sur les soins primaires.',
  locale: 'fr',
};

function seed(): Record<string, Row[]> {
  const item = (id: string, slug: string, icon: string, sort_order: number, status: string, published_at: string | null): Row =>
    ({ id, slug, icon, sort_order, status, published_at, updated_at: PAST });
  const typeTr = (type_id: string, locale: string, name: string, description: string | null = null): Row =>
    ({ type_id, locale, name, description, updated_at: PAST });
  const axisTr = (axis_id: string, locale: string, title: string): Row =>
    ({ axis_id, locale, title, description: null, updated_at: PAST });
  const message = (id: string, reference: string, created_at: string, status: string, extra: Row = {}): Row => ({
    id,
    reference,
    full_name: 'Jean Pierre',
    email: 'jean@exemple.org',
    organization: 'ONG Lakay',
    subject: 'general',
    message: `Texte confidentiel ${reference} : demande d’information sur vos formations.`,
    locale: 'ht',
    status,
    handled_at: null,
    handled_by: null,
    internal_notes: null,
    created_at,
    updated_at: created_at,
    ...extra,
  });
  return {
    admin_profiles: [
      { id: 'p-admin', user_id: USERS.admin, role: 'admin', is_active: true },
      { id: 'p-editor', user_id: USERS.editor, role: 'editor', is_active: true },
      { id: 'p-translator', user_id: USERS.translator, role: 'translator', is_active: true },
      { id: 'p-inactive', user_id: USERS.inactive, role: 'admin', is_active: false },
    ],
    audit_logs: [],
    // Ordre éditorial volontairement différent de l'ordre d'insertion.
    partnership_types: [
      item(TYPE.second, 'organisations-internationales', 'international-organizations', 20, 'published', PAST),
      item(TYPE.first, 'institutions-publiques', 'public-institutions', 10, 'published', PAST),
      item(TYPE.draft, 'brouillon', 'hospitals', 30, 'draft', null),
      item(TYPE.future, 'futur', 'hospitals', 40, 'published', FUTURE),
      item(TYPE.unpublished, 'depublie', 'hospitals', 50, 'draft', PAST),
    ],
    partnership_translations: [
      typeTr(TYPE.first, 'fr', 'Institutions publiques', 'Administrations et organismes publics.'),
      typeTr(TYPE.first, 'ht', 'Enstitisyon piblik', 'Administrasyon ak òganis piblik.'),
      typeTr(TYPE.second, 'fr', 'Organisations internationales'),
      typeTr(TYPE.draft, 'fr', 'Type brouillon'),
      typeTr(TYPE.future, 'fr', 'Type futur'),
      typeTr(TYPE.unpublished, 'fr', 'Type dépublié'),
    ],
    partnership_axes: [
      item(AXIS.first, 'renforcement-des-capacites', 'capacity-building', 10, 'published', PAST),
      item(AXIS.draft, 'axe-brouillon', 'research', 20, 'draft', null),
    ],
    partnership_axis_translations: [
      axisTr(AXIS.first, 'fr', 'Renforcement des capacités'),
      axisTr(AXIS.first, 'es', 'Fortalecimiento de capacidades'),
      axisTr(AXIS.draft, 'fr', 'Axe brouillon'),
    ],
    contact_messages: [
      message(MSG.old, 'C-0000000A', '2026-11-01T10:00:00.000Z', 'handled', {
        handled_at: '2026-11-02T10:00:00.000Z',
        handled_by: 'p-admin',
        internal_notes: 'Rappel effectué',
      }),
      message(MSG.recent, 'C-0000000B', '2026-12-20T10:00:00.000Z', 'new'),
    ],
  };
}

describe('Module M5 — Partenariats et contact (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let token: (sub: string) => Promise<string>;
  let resetThrottle: () => void;
  let db: MemoryDb;

  const http = () => request(app.getHttpServer());
  const as = async (user: keyof typeof USERS) => `Bearer ${await token(USERS[user])}`;
  const audit = () => db.rows('audit_logs').map((l) => [l.action, l.resource, l.resource_id, l.metadata]);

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

  // ===========================================================================
  describe('GET /partnerships', () => {
    it('ne renvoie que les types et axes publiés, dans l’ordre administrable, sans champ interne', async () => {
      const res = await http().get('/api/v1/partnerships?locale=fr').expect(200);
      expect(res.body).toEqual({
        types: [
          {
            slug: 'institutions-publiques',
            icon: 'public-institutions',
            name: 'Institutions publiques',
            description: 'Administrations et organismes publics.',
            locale: 'fr',
            fallback: false,
          },
          {
            slug: 'organisations-internationales',
            icon: 'international-organizations',
            name: 'Organisations internationales',
            description: null,
            locale: 'fr',
            fallback: false,
          },
        ],
        axes: [
          {
            slug: 'renforcement-des-capacites',
            icon: 'capacity-building',
            title: 'Renforcement des capacités',
            description: null,
            locale: 'fr',
            fallback: false,
          },
        ],
      });
      for (const table of ['partnership_types', 'partnership_axes']) {
        const q = queries.find((x) => x.table === table)!;
        expect(q.filters).toContainEqual(['eq', 'status', 'published']);
        expect(q.filters.some(([op, col]) => op === 'lte' && col === 'published_at')).toBe(true);
        expect(q.order).toEqual([['sort_order', true]]);
        expect(q.columns).not.toMatch(/\*|\bid\b|status|updated_at/);
      }
      expect(JSON.stringify(res.body)).not.toMatch(new RegExp(HIDDEN_TEXTS.join('|')));
    });

    it('sert la langue demandée, sinon le français avec fallback: true', async () => {
      const ht = await http().get('/api/v1/partnerships?locale=ht').expect(200);
      expect(ht.body.types.map((t: Row) => [t.name, t.locale, t.fallback])).toEqual([
        ['Enstitisyon piblik', 'ht', false],
        ['Organisations internationales', 'fr', true],
      ]);
      const es = await http().get('/api/v1/partnerships?locale=es').expect(200);
      expect(es.body.axes[0]).toMatchObject({ title: 'Fortalecimiento de capacidades', locale: 'es', fallback: false });
    });

    it('langue par défaut sans paramètre ; 400 pour une langue inconnue ou un paramètre en trop', async () => {
      await http().get('/api/v1/partnerships').expect(200);
      await http().get('/api/v1/partnerships?locale=de').expect(400);
      await http().get('/api/v1/partnerships?status=draft').expect(400);
    });

    it('ne publie aucune route de détail', async () => {
      await http().get('/api/v1/partnerships/institutions-publiques').expect(404);
    });
  });

  // ===========================================================================
  describe.each([
    {
      name: 'types',
      path: '/api/v1/admin/partnerships/types',
      table: 'partnership_types',
      translationTable: 'partnership_translations',
      resource: 'partnership_type',
      label: 'name',
      maxLabel: 120,
      icon: 'universities',
      foreignIcon: 'research',
      published: TYPE.first,
      draft: TYPE.draft,
      unpublished: TYPE.unpublished,
    },
    {
      name: 'axes',
      path: '/api/v1/admin/partnerships/axes',
      table: 'partnership_axes',
      translationTable: 'partnership_axis_translations',
      resource: 'partnership_axis',
      label: 'title',
      maxLabel: 160,
      icon: 'program-implementation',
      foreignIcon: 'universities',
      published: AXIS.first,
      draft: AXIS.draft,
      unpublished: null,
    },
  ])('/admin/partnerships/$name', (c) => {
    it('401 sans jeton et pour un compte inactif, sur chaque route', async () => {
      const routes: [string, string, object?][] = [
        ['get', c.path],
        ['get', `${c.path}/${c.published}`],
        ['post', c.path, { slug: 'nouveau', icon: c.icon }],
        ['patch', `${c.path}/${c.published}`, { sortOrder: 5 }],
        ['put', `${c.path}/${c.published}/translations/ht`, { [c.label]: 'Tèks' }],
        ['patch', `${c.path}/${c.published}/status`, { status: 'archived' }],
        ['delete', `${c.path}/${c.draft}`],
      ];
      for (const [method, url, body] of routes) {
        const call = () => (http() as unknown as Record<string, (u: string) => request.Test>)[method](url);
        await call().send(body).expect(401);
        await call().set('Authorization', await as('inactive')).send(body).expect(401);
      }
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it('le Traducteur lit et traduit (hors français), mais ne crée, ne modifie, ne publie ni ne supprime rien', async () => {
      const t = await as('translator');
      const list = await http().get(c.path).set('Authorization', t).expect(200);
      expect(list.body.meta.total).toBeGreaterThan(0);
      await http().get(`${c.path}/${c.draft}`).set('Authorization', t).expect(200);
      await http().post(c.path).set('Authorization', t).send({ slug: 'nouveau', icon: c.icon }).expect(403);
      await http().patch(`${c.path}/${c.published}`).set('Authorization', t).send({ sortOrder: 5 }).expect(403);
      await http().patch(`${c.path}/${c.published}/status`).set('Authorization', t).send({ status: 'archived' }).expect(403);
      await http().delete(`${c.path}/${c.draft}`).set('Authorization', t).expect(403);
      await http().put(`${c.path}/${c.published}/translations/fr`).set('Authorization', t).send({ [c.label]: 'Texte' }).expect(403);
      const res = await http()
        .put(`${c.path}/${c.published}/translations/ht`)
        .set('Authorization', t)
        .send({ [c.label]: '  Tèks ayisyen  ', description: '   ' })
        .expect(200);
      expect(res.body.translations).toContainEqual(
        expect.objectContaining({ locale: 'ht', [c.label]: 'Tèks ayisyen', description: null }),
      );
      expect(audit()).toEqual([[`${c.resource}.translate`, c.resource, c.published, { locale: 'ht', fields: [c.label, 'description'] }]]);
    });

    it('l’Éditeur crée en brouillon, modifie, publie et archive ; chaque écriture est auditée', async () => {
      const e = await as('editor');
      const created = await http().post(c.path).set('Authorization', e).send({ slug: 'nouveau', icon: c.icon, sortOrder: 70 }).expect(201);
      expect(created.body).toMatchObject({ slug: 'nouveau', icon: c.icon, sortOrder: 70, status: 'draft', publishedAt: null, translations: [] });
      const id = created.body.id as string;

      await http().patch(`${c.path}/${id}/status`).set('Authorization', e).send({ status: 'published' }).expect(409);
      await http().put(`${c.path}/${id}/translations/fr`).set('Authorization', e).send({ [c.label]: 'Nouveau', description: 'Description courte.' }).expect(200);
      await http().patch(`${c.path}/${id}`).set('Authorization', e).send({ sortOrder: 15 }).expect(200);
      const published = await http().patch(`${c.path}/${id}/status`).set('Authorization', e).send({ status: 'published' }).expect(200);
      expect(published.body.status).toBe('published');
      expect(published.body.publishedAt).toEqual(expect.any(String));

      const pub = await http().get('/api/v1/partnerships?locale=fr').expect(200);
      expect(JSON.stringify(pub.body)).toContain('Nouveau');

      await http().patch(`${c.path}/${id}/status`).set('Authorization', e).send({ status: 'archived' }).expect(200);
      const after = await http().get('/api/v1/partnerships?locale=fr').expect(200);
      expect(JSON.stringify(after.body)).not.toContain('Nouveau');

      expect(audit().map(([action, , , meta]) => [action, meta])).toEqual([
        [`${c.resource}.create`, { fields: ['slug', 'icon', 'sort_order'] }],
        [`${c.resource}.translate`, { locale: 'fr', fields: [c.label, 'description'] }],
        [`${c.resource}.update`, { fields: ['sort_order'] }],
        [`${c.resource}.status`, { from: 'draft', to: 'published' }],
        [`${c.resource}.status`, { from: 'published', to: 'archived' }],
      ]);
      expect(db.rows('audit_logs').every((l) => l.actor_id === 'p-editor')).toBe(true);
    });

    it('400 : champ interdit (statut, identifiant, date), icône hors liste, slug ou libellé invalides, null refusé', async () => {
      const a = await as('admin');
      const bad: object[] = [
        { slug: 'x', icon: c.icon, status: 'published' },
        { slug: 'x', icon: c.icon, id: UNKNOWN_ID },
        { slug: 'x', icon: c.icon, publishedAt: PAST },
        { slug: 'x', icon: c.foreignIcon },
        { slug: 'x', icon: '<svg onload=alert(1)>' },
        { slug: 'Avec Espace', icon: c.icon },
        { slug: 'x', icon: c.icon, sortOrder: -1 },
        { icon: c.icon },
      ];
      for (const body of bad) await http().post(c.path).set('Authorization', a).send(body).expect(400);
      await http().patch(`${c.path}/${c.published}`).set('Authorization', a).send({ slug: null }).expect(400);
      await http().patch(`${c.path}/${c.published}`).set('Authorization', a).send({ status: 'published' }).expect(400);
      await http().put(`${c.path}/${c.published}/translations/ht`).set('Authorization', a).send({ [c.label]: 'x'.repeat(c.maxLabel + 1) }).expect(400);
      await http().put(`${c.path}/${c.published}/translations/ht`).set('Authorization', a).send({ [c.label]: 'Ok', description: 'x'.repeat(401) }).expect(400);
      await http().put(`${c.path}/${c.published}/translations/de`).set('Authorization', a).send({ [c.label]: 'Ok' }).expect(400);
      await http().patch(`${c.path}/${c.published}/status`).set('Authorization', a).send({ status: 'supprime' }).expect(400);
      await http().get(`${c.path}?limit=51`).set('Authorization', a).expect(400);
      await http().get(`${c.path}/pas-un-uuid`).set('Authorization', a).expect(400);
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it('404 pour un identifiant inconnu', async () => {
      const a = await as('admin');
      await http().get(`${c.path}/${UNKNOWN_ID}`).set('Authorization', a).expect(404);
      await http().patch(`${c.path}/${UNKNOWN_ID}`).set('Authorization', a).send({ sortOrder: 1 }).expect(404);
      await http().put(`${c.path}/${UNKNOWN_ID}/translations/ht`).set('Authorization', a).send({ [c.label]: 'Ok' }).expect(404);
      await http().patch(`${c.path}/${UNKNOWN_ID}/status`).set('Authorization', a).send({ status: 'archived' }).expect(404);
      await http().delete(`${c.path}/${UNKNOWN_ID}`).set('Authorization', a).expect(404);
    });

    it('suppression : Administrateur seul, et seulement un élément jamais publié (sinon 409, archiver)', async () => {
      await http().delete(`${c.path}/${c.draft}`).set('Authorization', await as('editor')).expect(403);
      const a = await as('admin');
      const conflict = await http().delete(`${c.path}/${c.published}`).set('Authorization', a).expect(409);
      expect(conflict.body.message).toMatch(/archivez/);
      if (c.unpublished) await http().delete(`${c.path}/${c.unpublished}`).set('Authorization', a).expect(409);
      await http().delete(`${c.path}/${c.draft}`).set('Authorization', a).expect(204);
      expect(db.rows(c.table).some((r) => r.id === c.draft)).toBe(false);
      expect(audit()).toEqual([[`${c.resource}.delete`, c.resource, c.draft, {}]]);
    });

    it('doublon de slug : 409 sans détail SQL', async () => {
      const res = await http()
        .post(c.path)
        .set('Authorization', await as('editor'))
        .send({ slug: c.name === 'types' ? 'institutions-publiques' : 'renforcement-des-capacites', icon: c.icon })
        .expect(409);
      expect(JSON.stringify(res.body)).not.toMatch(/duplicate|constraint|23505/i);
    });
  });

  // ===========================================================================
  describe('POST /contact', () => {
    it('enregistre le message (textes rognés, objet, langue, état « nouveau ») et renvoie une référence courte', async () => {
      const res = await http().post('/api/v1/contact').send(VALID_MESSAGE).expect(201);
      expect(res.body).toEqual({ reference: expect.stringMatching(/^C-[0-9A-F]{8}$/) });
      const stored = db.rows('contact_messages').find((m) => m.reference === res.body.reference)!;
      expect(stored).toMatchObject({
        full_name: 'Marie Joseph',
        email: 'marie@exemple.ht',
        organization: 'Ministère de la Santé',
        subject: 'partnership',
        message: VALID_MESSAGE.message,
        locale: 'fr',
        status: 'new',
        handled_by: null,
      });
      const insert = queries.find((q) => q.table === 'contact_messages' && q.op === 'insert')!;
      expect(insert.schema).toBe('private');
      expect(Object.keys(insert.payload!).sort()).toEqual(['email', 'full_name', 'locale', 'message', 'organization', 'subject']);
      expect(insert.columns).toBe('reference');
    });

    it('objet facultatif : « general » par défaut ; aucun jeton requis', async () => {
      const { subject: _omit, ...withoutSubject } = VALID_MESSAGE;
      await http().post('/api/v1/contact').send(withoutSubject).expect(201);
      expect(db.rows('contact_messages').at(-1)).toMatchObject({ subject: 'general' });
    });

    it('400 pour un champ manquant, trop court, trop long, mal formé ou hors liste', async () => {
      const cases: Row[] = [
        { fullName: undefined },
        { fullName: ' M ' },
        { fullName: 'x'.repeat(151) },
        { fullName: 'Marie\u0000Joseph' },
        { fullName: 'Marie\nJoseph' },
        { email: 'pas-un-email' },
        { email: 'marie@localhost' },
        { email: `${'a'.repeat(250)}@exemple.ht` },
        { organization: undefined },
        { organization: '   ' },
        { message: 'Trop court.' },
        { message: `   ${'a'.repeat(15)}   ` },
        { message: 'a'.repeat(3001) },
        { message: 'Message assez long pour passer\u0007 mais avec un caractère de contrôle.' },
        { subject: 'medical' },
        { locale: 'de' },
        { locale: undefined },
        { fullName: 42 },
        { website: 'x'.repeat(201) },
      ];
      for (const patch of cases) {
        resetThrottle(); // la limite compte aussi les envois refusés
        await http().post('/api/v1/contact').send({ ...VALID_MESSAGE, ...patch }).expect(400);
      }
      expect(db.rows('contact_messages')).toHaveLength(2);
    });

    it('400 pour tout champ interne ou inconnu (statut, traitement, notes, champ médical)', async () => {
      for (const extra of [
        { status: 'handled' },
        { handled_by: 'p-admin' },
        { handledBy: 'p-admin' },
        { internalNotes: 'x' },
        { reference: 'C-00000000' },
        { id: UNKNOWN_ID },
        { diagnosis: 'x' },
        { ip: '1.2.3.4' },
      ]) {
        resetThrottle();
        await http().post('/api/v1/contact').send({ ...VALID_MESSAGE, ...extra }).expect(400);
      }
      expect(db.rows('contact_messages')).toHaveLength(2);
    });

    it('accepte retours à la ligne et accents dans le message', async () => {
      const message = 'Bonjou,\nNou ta renmen kolabore sou yon pwojè rechèch.\n\tMèsi !';
      await http().post('/api/v1/contact').send({ ...VALID_MESSAGE, message, locale: 'ht' }).expect(201);
      expect(db.rows('contact_messages').at(-1)).toMatchObject({ message, locale: 'ht' });
    });

    it('champ piège rempli : même réponse, rien n’est enregistré', async () => {
      const res = await http().post('/api/v1/contact').send({ ...VALID_MESSAGE, website: 'https://spam.example' }).expect(201);
      expect(res.body).toEqual({ reference: expect.stringMatching(/^C-[0-9A-F]{8}$/) });
      expect(db.rows('contact_messages')).toHaveLength(2);
      expect(queries.some((q) => q.table === 'contact_messages')).toBe(false);
    });

    it('limite le débit à 5 envois par minute (429 ensuite) ; les envois refusés comptent aussi', async () => {
      for (let i = 0; i < 5; i += 1) await http().post('/api/v1/contact').send(VALID_MESSAGE).expect(201);
      await http().post('/api/v1/contact').send(VALID_MESSAGE).expect(429);
      expect(db.rows('contact_messages')).toHaveLength(7);

      resetThrottle();
      for (let i = 0; i < 5; i += 1) await http().post('/api/v1/contact').send({}).expect(400);
      await http().post('/api/v1/contact').send(VALID_MESSAGE).expect(429);
      expect(db.rows('contact_messages')).toHaveLength(7);
    });

    it('erreur de base : 500 générique avec requestId, sans détail', async () => {
      db.failNext.add('contact_messages');
      const res = await http().post('/api/v1/contact').send(VALID_MESSAGE).expect(500);
      expect(res.body.requestId).toEqual(expect.any(String));
      expect(JSON.stringify(res.body)).not.toMatch(/relation|secret|contact_messages|Marie|stack/i);
    });

    it('GET /contact n’existe pas (le visiteur ne relit jamais ses messages)', async () => {
      await http().get('/api/v1/contact').expect(404);
    });
  });

  // ===========================================================================
  describe('/admin/contact-messages', () => {
    const adm = '/api/v1/admin/contact-messages';

    it('401 sans jeton et pour un compte inactif ; 403 pour l’Éditeur et le Traducteur, sur chaque route', async () => {
      const routes: [string, string, object?][] = [
        ['get', adm],
        ['get', `${adm}/${MSG.recent}`],
        ['patch', `${adm}/${MSG.recent}`, { status: 'in_progress' }],
        ['delete', `${adm}/${MSG.recent}`],
      ];
      for (const [method, url, body] of routes) {
        const call = () => (http() as unknown as Record<string, (u: string) => request.Test>)[method](url);
        await call().send(body).expect(401);
        await call().set('Authorization', await as('inactive')).send(body).expect(401);
        await call().set('Authorization', await as('editor')).send(body).expect(403);
        await call().set('Authorization', await as('translator')).send(body).expect(403);
      }
      expect(db.rows('contact_messages').find((m) => m.id === MSG.recent)).toMatchObject({ status: 'new' });
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it('liste paginée du plus récent au plus ancien, sans le texte du message, filtrable par état', async () => {
      const a = await as('admin');
      const res = await http().get(adm).set('Authorization', a).expect(200);
      expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(res.body.data.map((m: Row) => m.reference)).toEqual(['C-0000000B', 'C-0000000A']);
      expect(res.body.data[0]).toEqual({
        id: MSG.recent,
        reference: 'C-0000000B',
        fullName: 'Jean Pierre',
        email: 'jean@exemple.org',
        organization: 'ONG Lakay',
        subject: 'general',
        locale: 'ht',
        status: 'new',
        createdAt: '2026-12-20T10:00:00.000Z',
        handledAt: null,
      });
      const q = queries.find((x) => x.table === 'contact_messages')!;
      expect(q.schema).toBe('private');
      expect(q.columns).not.toMatch(/\*|message|internal_notes/);

      const handled = await http().get(`${adm}?status=handled&limit=1`).set('Authorization', a).expect(200);
      expect(handled.body.data.map((m: Row) => m.reference)).toEqual(['C-0000000A']);
      await http().get(`${adm}?limit=51`).set('Authorization', a).expect(400);
      await http().get(`${adm}?status=published`).set('Authorization', a).expect(400);
      await http().get(`${adm}?q=x`).set('Authorization', a).expect(400);
    });

    it('détail complet ; 404 pour un identifiant inconnu, 400 pour un identifiant mal formé', async () => {
      const a = await as('admin');
      const res = await http().get(`${adm}/${MSG.old}`).set('Authorization', a).expect(200);
      expect(res.body).toMatchObject({
        reference: 'C-0000000A',
        message: expect.stringContaining('Texte confidentiel C-0000000A'),
        internalNotes: 'Rappel effectué',
        handledBy: 'p-admin',
        handledAt: '2026-11-02T10:00:00.000Z',
        status: 'handled',
      });
      await http().get(`${adm}/${UNKNOWN_ID}`).set('Authorization', a).expect(404);
      await http().get(`${adm}/pas-un-uuid`).set('Authorization', a).expect(400);
    });

    it('passer à « traité » enregistre l’administrateur et la date ; audit sans contenu', async () => {
      const a = await as('admin');
      await http().patch(`${adm}/${MSG.recent}`).set('Authorization', a).send({ status: 'in_progress' }).expect(200);
      const res = await http()
        .patch(`${adm}/${MSG.recent}`)
        .set('Authorization', a)
        .send({ status: 'handled', internalNotes: '  Réponse envoyée par e-mail.  ' })
        .expect(200);
      expect(res.body).toMatchObject({ status: 'handled', handledBy: 'p-admin', internalNotes: 'Réponse envoyée par e-mail.' });
      expect(res.body.handledAt).toEqual(expect.any(String));
      expect(audit()).toEqual([
        ['contact_message.status_change', 'contact_message', MSG.recent, { from: 'new', to: 'in_progress' }],
        ['contact_message.status_change', 'contact_message', MSG.recent, { from: 'in_progress', to: 'handled' }],
        ['contact_message.update', 'contact_message', MSG.recent, { fields: ['internal_notes'] }],
      ]);
      expect(JSON.stringify(db.rows('audit_logs'))).not.toMatch(/Réponse envoyée|Texte confidentiel|jean@exemple/);
    });

    it('notes seules, effacement par null ; même état : rien n’est écrit ni audité', async () => {
      const a = await as('admin');
      await http().patch(`${adm}/${MSG.old}`).set('Authorization', a).send({ internalNotes: null }).expect(200);
      expect(db.rows('contact_messages').find((m) => m.id === MSG.old)).toMatchObject({ internal_notes: null, status: 'handled' });
      await http().patch(`${adm}/${MSG.old}`).set('Authorization', a).send({ status: 'handled' }).expect(200);
      expect(audit()).toEqual([['contact_message.update', 'contact_message', MSG.old, { fields: ['internal_notes'] }]]);
    });

    it('400 : corps vide, état inconnu, contenu du visiteur ou champ de traitement fourni', async () => {
      const a = await as('admin');
      for (const body of [
        {},
        { status: 'spam' },
        { status: null },
        { message: 'Modifié' },
        { email: 'autre@exemple.ht' },
        { fullName: 'Autre' },
        { handledBy: 'p-editor' },
        { handled_by: 'p-editor' },
        { handledAt: PAST },
        { internalNotes: 'x'.repeat(2001) },
      ]) {
        await http().patch(`${adm}/${MSG.recent}`).set('Authorization', a).send(body).expect(400);
      }
      expect(db.rows('contact_messages').find((m) => m.id === MSG.recent)).toMatchObject({ status: 'new', internal_notes: null });
      expect(db.rows('audit_logs')).toHaveLength(0);
    });

    it('suppression (demande de la personne) : 204 et audit, puis 404', async () => {
      const a = await as('admin');
      await http().delete(`${adm}/${MSG.old}`).set('Authorization', a).expect(204);
      expect(db.rows('contact_messages').map((m) => m.id)).toEqual([MSG.recent]);
      expect(audit()).toEqual([['contact_message.delete', 'contact_message', MSG.old, {}]]);
      await http().delete(`${adm}/${MSG.old}`).set('Authorization', a).expect(404);
      await http().patch(`${adm}/${UNKNOWN_ID}`).set('Authorization', a).send({ status: 'archived' }).expect(404);
    });

    it('échec du journal d’audit : 500 générique, sans détail', async () => {
      db.failNext.add('audit_logs');
      const res = await http().patch(`${adm}/${MSG.recent}`).set('Authorization', await as('admin')).send({ status: 'archived' }).expect(500);
      expect(JSON.stringify(res.body)).not.toMatch(/relation|audit_logs|stack|secret/i);
    });
  });
});
