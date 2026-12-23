import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { InMemoryMailTransport, MailError, MailTransport } from '@nestjs/mail';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { hashToken } from '../src/modules/newsletter/newsletter-tokens.js';
import type { RecordedQuery } from './support/fake-supabase.js';
import { MemoryDb, type Row } from './support/memory-db.js';

/**
 * Module M8 Infolettre, routes publiques (infolettre activée) : inscription
 * avec double confirmation, confirmation et désabonnement par jeton, sur une
 * base en mémoire et un transport d'e-mails en mémoire. Les fonctions SQL de
 * 0013 sont testées à part sur PostgreSQL.
 */

const EMAIL = 'marie@exemple.org';
const url = '/api/v1/newsletter';
const subscribe = (extra: Row = {}) => ({ email: EMAIL, locale: 'fr', consent: true, ...extra });

describe('Module M8 — Infolettre (e2e)', () => {
  let app: INestApplication<App>;
  let queries: RecordedQuery[];
  let resetThrottle: () => void;
  let db: MemoryDb;
  const mails = new InMemoryMailTransport();

  const http = () => request(app.getHttpServer());
  const subscriber = () => db.rows('newsletter_subscribers').find((r) => r.email === EMAIL);
  /** L'e-mail part après la réponse : on attend qu'il arrive. */
  const waitForMails = async (count: number) => {
    for (let i = 0; i < 50 && mails.mails.length < count; i++) await new Promise((r) => setTimeout(r, 10));
    return mails.mails;
  };
  const tokenFrom = (kind: 'confirmation' | 'desabonnement', index = 0) =>
    mails.mails[index].link(kind).hash.replace('#jeton=', '');

  beforeAll(async () => {
    Object.assign(process.env, {
      NEWSLETTER_ENABLED: 'true',
      SMTP_URL: 'smtp://127.0.0.1:2525',
      MAIL_FROM: 'PIWÈT SANTE AYITI <infolettre@exemple.org>',
      NEWSLETTER_DAILY_CAP: '3',
    });
    const { createTestApp } = await import('./support/test-app.js');
    ({ app, queries, resetThrottle } = await createTestApp(
      (query) => db.resolve(query),
      (builder) => builder.overrideProvider(MailTransport).useValue(mails),
    ));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    db = new MemoryDb({ newsletter_subscribers: [] });
    queries.length = 0;
    mails.clear();
    resetThrottle();
  });

  // ---------------------------------------------------------------------------
  describe('POST /newsletter/subscriptions', () => {
    it('inscrit en attente (202), ne stocke que les empreintes et envoie l’e-mail de confirmation', async () => {
      const res = await http().post(`${url}/subscriptions`).send(subscribe({ email: '  Marie@Exemple.ORG ' })).expect(202);
      expect(res.body).toEqual({ status: 'pending' });
      const [mail] = await waitForMails(1);
      expect(mail.to[0].address).toBe(EMAIL);
      expect(mail.subject).toContain('Confirmez votre inscription');

      const row = subscriber()!;
      expect(row).toMatchObject({ status: 'pending', locale: 'fr', consent_version: 'v1' });
      const confirm = tokenFrom('confirmation');
      const unsubscribe = tokenFrom('desabonnement');
      expect(row.confirm_token_hash).toBe(hashToken(confirm));
      expect(row.unsubscribe_token_hash).toBe(hashToken(unsubscribe));
      expect(JSON.stringify(row)).not.toContain(confirm);

      const call = queries.find((q) => q.op === 'rpc' && q.table === 'newsletter_subscribe')!;
      expect(call.schema).toBe('private');
      expect(JSON.stringify(call.payload)).not.toContain(confirm);
      expect(call.payload).toMatchObject({ p_email: EMAIL, p_locale: 'fr', p_consent_version: 'v1', p_daily_cap: 3 });
    });

    it('même réponse pour une adresse déjà en attente (sans nouvel e-mail) ou déjà confirmée', async () => {
      await http().post(`${url}/subscriptions`).send(subscribe()).expect(202);
      await waitForMails(1);
      const again = await http().post(`${url}/subscriptions`).send(subscribe({ locale: 'ht' })).expect(202);
      expect(again.body).toEqual({ status: 'pending' });
      subscriber()!.status = 'confirmed';
      const confirmed = await http().post(`${url}/subscriptions`).send(subscribe()).expect(202);
      expect(confirmed.body).toEqual({ status: 'pending' });
      await new Promise((r) => setTimeout(r, 50));
      expect(mails.mails).toHaveLength(1);
    });

    it('plafond quotidien atteint : même réponse, aucun e-mail', async () => {
      for (const n of [1, 2, 3, 4]) {
        await http().post(`${url}/subscriptions`).send(subscribe({ email: `p${n}@exemple.org` })).expect(202);
      }
      await new Promise((r) => setTimeout(r, 50));
      expect(mails.mails).toHaveLength(3);
      expect(db.rows('newsletter_subscribers').map((r) => r.email)).not.toContain('p4@exemple.org');
    });

    it('champ piège rempli : même réponse, rien enregistré ni envoyé', async () => {
      const res = await http().post(`${url}/subscriptions`).send(subscribe({ website: 'https://spam.example' })).expect(202);
      expect(res.body).toEqual({ status: 'pending' });
      await new Promise((r) => setTimeout(r, 50));
      expect(db.rows('newsletter_subscribers')).toEqual([]);
      expect(mails.mails).toHaveLength(0);
      expect(queries.some((q) => q.op === 'rpc')).toBe(false);
    });

    it.each([
      ['consentement absent', { consent: undefined }],
      ['consentement refusé', { consent: false }],
      ['consentement en texte', { consent: 'true' }],
      ['e-mail invalide', { email: 'pas-un-email' }],
      ['e-mail avec nom affiché', { email: 'Marie <marie@exemple.org>' }],
      ['e-mail trop long', { email: `${'a'.repeat(250)}@exemple.org` }],
      ['langue inconnue', { locale: 'de' }],
      ['champ interdit (statut)', { status: 'confirmed' }],
      ['champ interdit (jeton)', { token: 'x' }],
      ['champ piège trop long', { website: 'x'.repeat(201) }],
    ])('refuse : %s (400), sans appel à la base', async (_label, override) => {
      await http().post(`${url}/subscriptions`).send(subscribe(override)).expect(400);
      expect(queries).toHaveLength(0);
    });

    it('échec de l’envoi : la réponse reste 202 et le journal ne contient que l’adresse masquée', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn');
      // Refus définitif du serveur (5xx) : pas de nouvelle tentative.
      mails.failNext(new MailError('550 boîte refusée', { permanent: true, code: 550 }));
      await http().post(`${url}/subscriptions`).send(subscribe()).expect(202);
      for (let i = 0; i < 50 && warn.mock.calls.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
      const logged = warn.mock.calls.map((c) => String(c[0])).join('\n');
      expect(logged).toContain('m***@e***.org');
      expect(logged).not.toContain(EMAIL);
      warn.mockRestore();
    });

    it('erreur de la base : 500 générique, sans l’adresse ni détail', async () => {
      db.failNext.add('newsletter_subscribe');
      const res = await http().post(`${url}/subscriptions`).send(subscribe()).expect(500);
      expect(JSON.stringify(res.body)).not.toMatch(/marie|relation|newsletter/i);
      expect(res.body.requestId).toBeDefined();
    });

    it('limite le débit à 5 inscriptions par minute (429 ensuite)', async () => {
      for (let i = 0; i < 5; i++) await http().post(`${url}/subscriptions`).send(subscribe({ email: `d${i}@exemple.org` })).expect(202);
      await http().post(`${url}/subscriptions`).send(subscribe({ email: 'd9@exemple.org' })).expect(429);
    });
  });

  it('GET /site-settings indique l’infolettre activée', async () => {
    db.rows('site_settings').push({ singleton: true, site_name: 'PIWÈT SANTE AYITI', default_locale: 'ht', email: 'a@b.org', phones: [] });
    const res = await http().get('/api/v1/site-settings?locale=fr').expect(200);
    expect(res.body.newsletterEnabled).toBe(true);
  });

  // ---------------------------------------------------------------------------
  describe('POST /newsletter/confirmations et /newsletter/unsubscriptions', () => {
    const subscribeAndGetTokens = async () => {
      await http().post(`${url}/subscriptions`).send(subscribe()).expect(202);
      await waitForMails(1);
      return { confirm: tokenFrom('confirmation'), unsubscribe: tokenFrom('desabonnement') };
    };

    it('confirme avec le jeton de l’e-mail ; une seconde utilisation est refusée (400 générique)', async () => {
      const { confirm } = await subscribeAndGetTokens();
      const ok = await http().post(`${url}/confirmations`).send({ token: confirm }).expect(200);
      expect(ok.body).toEqual({ status: 'confirmed' });
      expect(subscriber()!.status).toBe('confirmed');
      const again = await http().post(`${url}/confirmations`).send({ token: confirm }).expect(400);
      expect(again.body.message).toBe('Lien invalide ou expiré');
    });

    it('jeton expiré, inconnu ou de désabonnement : même refus 400', async () => {
      const { confirm, unsubscribe } = await subscribeAndGetTokens();
      subscriber()!.confirm_expires_at = new Date(Date.now() - 1000).toISOString();
      for (const token of [confirm, 'A'.repeat(43), unsubscribe]) {
        const res = await http().post(`${url}/confirmations`).send({ token }).expect(400);
        expect(res.body.message).toBe('Lien invalide ou expiré');
      }
    });

    it('désabonne ; un clic répété reste accepté ; un jeton inconnu est refusé', async () => {
      const { unsubscribe } = await subscribeAndGetTokens();
      const ok = await http().post(`${url}/unsubscriptions`).send({ token: unsubscribe }).expect(200);
      expect(ok.body).toEqual({ status: 'unsubscribed' });
      expect(subscriber()!.status).toBe('unsubscribed');
      await http().post(`${url}/unsubscriptions`).send({ token: unsubscribe }).expect(200);
      const unknown = await http().post(`${url}/unsubscriptions`).send({ token: 'B'.repeat(43) }).expect(400);
      expect(unknown.body.message).toBe('Lien invalide ou expiré');
    });

    it.each([
      ['jeton absent', {}],
      ['jeton trop court', { token: 'abc' }],
      ['jeton avec caractère interdit', { token: `${'A'.repeat(42)}%` }],
      ['jeton piégé', { token: "' or 1=1 --" }],
      ['champ interdit', { token: 'A'.repeat(43), email: EMAIL }],
    ])('refuse : %s (400), sans appel à la base', async (_label, body) => {
      await http().post(`${url}/confirmations`).send(body).expect(400);
      await http().post(`${url}/unsubscriptions`).send(body).expect(400);
      expect(queries).toHaveLength(0);
    });

    it('le jeton n’est transmis à la base que sous forme d’empreinte', async () => {
      const { confirm } = await subscribeAndGetTokens();
      queries.length = 0;
      await http().post(`${url}/confirmations`).send({ token: confirm }).expect(200);
      const call = queries.find((q) => q.table === 'newsletter_confirm')!;
      expect(call.payload).toEqual({ p_confirm_hash: hashToken(confirm) });
    });

    it('limite le débit à 10 requêtes par minute (429 ensuite)', async () => {
      for (let i = 0; i < 10; i++) await http().post(`${url}/confirmations`).send({ token: 'C'.repeat(43) }).expect(400);
      await http().post(`${url}/confirmations`).send({ token: 'C'.repeat(43) }).expect(429);
    });
  });
});
