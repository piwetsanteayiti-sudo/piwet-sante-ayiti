import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
  type JWK,
} from 'jose';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Roles } from '../src/auth/roles.js';
import { JWT_KEY_RESOLVER } from '../src/auth/token-verifier.service.js';
import { SUPABASE_CLIENT } from '../src/database/supabase.provider.js';
import { createFakeSupabase, type RecordedQuery } from './support/fake-supabase.js';
import { PublicCacheService } from '../src/common/public-cache/public-cache.service.js';

const SUPABASE_URL = 'https://projet-de-test.supabase.co';
const ISSUER = `${SUPABASE_URL}/auth/v1`;

const USERS = {
  admin: '00000000-0000-4000-8000-00000000000a',
  editor: '00000000-0000-4000-8000-00000000000e',
  inactive: '00000000-0000-4000-8000-000000000001',
  noProfile: '00000000-0000-4000-8000-000000000002',
};

const PROFILES: Record<string, { id: string; role: string; is_active: boolean }> = {
  [USERS.admin]: { id: 'profil-admin', role: 'admin', is_active: true },
  [USERS.editor]: { id: 'profil-editeur', role: 'editor', is_active: true },
  [USERS.inactive]: { id: 'profil-inactif', role: 'admin', is_active: false },
};

/** Routes de test uniquement : vérifient les rôles et le refus par défaut. */
@Controller('test-acces')
class TestAccessController {
  @Get('admin-seulement')
  @Roles('admin')
  adminOnly() {
    return { ok: true };
  }

  @Get('sans-roles')
  withoutRoles() {
    return { ok: true };
  }
}

describe('API socle M0 (e2e)', () => {
  let app: INestApplication<App>;
  let privateKey: CryptoKey;
  let otherKey: CryptoKey;
  let failDatabase = false;
  let queries: RecordedQuery[];

  function resolve(query: RecordedQuery) {
    if (failDatabase) return { data: null, error: { message: 'relation "secret" violates…' } };
    const userFilter = query.filters.find(([, column]) => column === 'user_id');
    switch (query.table) {
      case 'admin_profiles':
        return { data: PROFILES[userFilter?.[2] as string] ?? null, error: null };
      case 'site_settings':
        return {
          data: {
            site_name: 'PIWÈT SANTE AYITI',
            default_locale: 'ht',
            email: 'piwetsanteayiti@gmail.com',
            phones: ['+(509) 33 84 6346', '+1 (912) 915 1830'],
          },
          error: null,
        };
      case 'social_links':
        return { data: [{ network: 'facebook', url: 'https://facebook.com/exemple' }], error: null };
      case 'navigation_items':
        return {
          data: [
            {
              id: 'n1',
              parent_id: null,
              route: '/',
              sort_order: 10,
              navigation_translations: [{ locale: 'fr', label: 'Accueil' }],
            },
            {
              id: 'n2',
              parent_id: null,
              route: '/contact',
              sort_order: 90,
              navigation_translations: [
                { locale: 'fr', label: 'Contact' },
                { locale: 'ht', label: 'Kontakte Nou' },
              ],
            },
          ],
          error: null,
        };
      default:
        return { data: null, error: { message: 'table inconnue' } };
    }
  }

  async function token(
    sub: string,
    options: { key?: CryptoKey; issuer?: string; expiresIn?: string; aal?: string | null } = {},
  ) {
    // aal2 par défaut (double authentification validée) ; null : revendication absente.
    const aal = options.aal === undefined ? 'aal2' : options.aal;
    return new SignJWT({ role: 'authenticated', ...(aal !== null && { aal }) })
      .setProtectedHeader({ alg: 'ES256', kid: 'cle-test' })
      .setSubject(sub)
      .setIssuer(options.issuer ?? ISSUER)
      .setAudience('authenticated')
      .setIssuedAt()
      .setExpirationTime(options.expiresIn ?? '1h')
      .sign(options.key ?? privateKey);
  }

  beforeAll(async () => {
    const pair = await generateKeyPair('ES256');
    privateKey = pair.privateKey;
    otherKey = (await generateKeyPair('ES256')).privateKey;
    const jwk: JWK = { ...(await exportJWK(pair.publicKey)), kid: 'cle-test', alg: 'ES256' };

    const fake = createFakeSupabase(resolve);
    queries = fake.queries;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestAccessController],
    })
      .overrideProvider(SUPABASE_CLIENT)
      .useValue(fake.client)
      .overrideProvider(JWT_KEY_RESOLVER)
      .useValue(createLocalJWKSet({ keys: [jwk] }))
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    failDatabase = false;
    queries.length = 0;
    // Cache public (M9) vidé : chaque test interroge réellement la base.
    app.get(PublicCacheService).clear();
  });

  describe('GET /health', () => {
    it('répond sans jeton, avec une réponse minimale', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      expect(res.body).toEqual({ status: 'ok' });
    });

    it('envoie les en-têtes de sécurité et un identifiant de requête', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });
  });

  describe('accès refusé aux routes d’administration', () => {
    const me = () => request(app.getHttpServer()).get('/api/v1/admin/me');

    it('sans jeton → 401', async () => {
      const res = await me().expect(401);
      expect(res.body).toMatchObject({ statusCode: 401, message: 'Authentification requise' });
    });

    it('en-tête mal formé → 401', async () => {
      await me().set('Authorization', 'Bearer pas-un-jeton').expect(401);
    });

    it('jeton signé par une autre clé → 401', async () => {
      await me()
        .set('Authorization', `Bearer ${await token(USERS.admin, { key: otherKey })}`)
        .expect(401);
    });

    it('jeton d’un autre émetteur → 401', async () => {
      await me()
        .set(
          'Authorization',
          `Bearer ${await token(USERS.admin, { issuer: 'https://autre.supabase.co/auth/v1' })}`,
        )
        .expect(401);
    });

    it('jeton expiré → 401', async () => {
      await me()
        .set('Authorization', `Bearer ${await token(USERS.admin, { expiresIn: '-1m' })}`)
        .expect(401);
    });

    it('compte sans profil d’administration → 401', async () => {
      await me().set('Authorization', `Bearer ${await token(USERS.noProfile)}`).expect(401);
    });

    it('compte inactif → 401', async () => {
      await me().set('Authorization', `Bearer ${await token(USERS.inactive)}`).expect(401);
    });

    it('rôle insuffisant → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/test-acces/admin-seulement')
        .set('Authorization', `Bearer ${await token(USERS.editor)}`)
        .expect(403);
    });

    it('route protégée sans @Roles → 403, même pour un administrateur', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/test-acces/sans-roles')
        .set('Authorization', `Bearer ${await token(USERS.admin)}`)
        .expect(403);
    });

    it('rôle autorisé → 200, profil relu en base', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/test-acces/admin-seulement')
        .set('Authorization', `Bearer ${await token(USERS.admin)}`)
        .expect(200);
      const res = await me().set('Authorization', `Bearer ${await token(USERS.editor)}`).expect(200);
      expect(res.body).toEqual({ id: 'profil-editeur', role: 'editor', displayName: null, aal: 'aal2', mfaRequired: false });
      expect(queries.some((q) => q.schema === 'private' && q.table === 'admin_profiles')).toBe(true);
    });

    describe('double authentification obligatoire pour l’Administrateur (M7)', () => {
      const adminOnly = () => request(app.getHttpServer()).get('/api/v1/test-acces/admin-seulement');

      it.each(['aal1', null, 'aal3'])('Administrateur avec aal=%s → 403 « Double authentification requise »', async (aal) => {
        const res = await adminOnly().set('Authorization', `Bearer ${await token(USERS.admin, { aal })}`).expect(403);
        expect(res.body.message).toBe('Double authentification requise');
      });

      it('GET /admin/me reste accessible en aal1 et indique que le code MFA est requis', async () => {
        const res = await me().set('Authorization', `Bearer ${await token(USERS.admin, { aal: 'aal1' })}`).expect(200);
        expect(res.body).toEqual({ id: 'profil-admin', role: 'admin', displayName: null, aal: 'aal1', mfaRequired: true });
      });

      it('l’Éditeur n’a pas besoin du code MFA', async () => {
        const res = await me().set('Authorization', `Bearer ${await token(USERS.editor, { aal: 'aal1' })}`).expect(200);
        expect(res.body).toMatchObject({ role: 'editor', aal: 'aal1', mfaRequired: false });
      });
    });

    it('champ interdit dans la requête → 400', async () => {
      await me()
        .query({ role: 'admin' })
        .set('Authorization', `Bearer ${await token(USERS.editor)}`)
        .expect(200);
      // GET /admin/me n'a pas de DTO de requête : un paramètre de rôle ne
      // change rien. Sur une route publique avec DTO, il est refusé :
      await request(app.getHttpServer()).get('/api/v1/navigation?role=admin').expect(400);
    });
  });

  describe('GET /site-settings', () => {
    it('renvoie les paramètres publics, sans champ interne', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/site-settings?locale=fr').expect(200);
      expect(res.body).toEqual({
        siteName: 'PIWÈT SANTE AYITI',
        defaultLocale: 'ht',
        email: 'piwetsanteayiti@gmail.com',
        phones: ['+(509) 33 84 6346', '+1 (912) 915 1830'],
        socialLinks: [{ network: 'facebook', url: 'https://facebook.com/exemple' }],
        // Infolettre désactivée par défaut (M8).
        newsletterEnabled: false,
      });
      const links = queries.find((q) => q.table === 'social_links');
      expect(links?.filters).toContainEqual(['eq', 'visible', true]);
    });

    it('refuse une langue inconnue (400)', async () => {
      await request(app.getHttpServer()).get('/api/v1/site-settings?locale=de').expect(400);
    });
  });

  describe('GET /navigation', () => {
    it('filtre le statut publié et la visibilité dans la requête', async () => {
      await request(app.getHttpServer()).get('/api/v1/navigation').expect(200);
      const nav = queries.find((q) => q.table === 'navigation_items');
      expect(nav?.filters).toContainEqual(['eq', 'status', 'published']);
      expect(nav?.filters).toContainEqual(['eq', 'visible', true]);
      expect(nav?.columns).not.toContain('*');
    });

    it('renvoie les libellés de la langue demandée, avec repli signalé', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/navigation?locale=ht').expect(200);
      expect(res.body).toEqual([
        { route: '/', label: 'Accueil', locale: 'fr', fallback: true, children: [] },
        { route: '/contact', label: 'Kontakte Nou', locale: 'ht', fallback: false, children: [] },
      ]);
    });
  });

  describe('erreurs internes', () => {
    it('renvoie un message générique avec requestId, sans détail de la base', async () => {
      failDatabase = true;
      const res = await request(app.getHttpServer()).get('/api/v1/navigation').expect(500);
      expect(res.body).toEqual({
        statusCode: 500,
        error: 'INTERNAL_SERVER_ERROR',
        message: 'Une erreur interne est survenue. Merci de réessayer plus tard.',
        requestId: res.headers['x-request-id'],
      });
      expect(JSON.stringify(res.body)).not.toContain('relation');
    });
  });
});
