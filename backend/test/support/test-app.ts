import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from 'jose';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { JWT_KEY_RESOLVER } from '../../src/auth/token-verifier.service.js';
import { SUPABASE_CLIENT } from '../../src/database/supabase.provider.js';
import { createFakeSupabase, type RecordedQuery, type Resolver } from './fake-supabase.js';

export const SUPABASE_URL = 'https://projet-de-test.supabase.co';
export const ISSUER = `${SUPABASE_URL}/auth/v1`;

/**
 * Application complète (AppModule, guards, pipes, filtre) avec un faux
 * client Supabase et une clé de signature ES256 générée pour le test.
 */
export async function createTestApp(resolve: Resolver): Promise<{
  app: INestApplication<App>;
  queries: RecordedQuery[];
  token: (sub: string) => Promise<string>;
}> {
  const pair = await generateKeyPair('ES256');
  const jwk: JWK = { ...(await exportJWK(pair.publicKey)), kid: 'cle-test', alg: 'ES256' };
  const fake = createFakeSupabase(resolve);

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SUPABASE_CLIENT)
    .useValue(fake.client)
    .overrideProvider(JWT_KEY_RESOLVER)
    .useValue(createLocalJWKSet({ keys: [jwk] }))
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();

  return { app, queries: fake.queries, token: (sub) => signToken(pair.privateKey, sub) };
}

function signToken(key: CryptoKey, sub: string): Promise<string> {
  return new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'cle-test' })
    .setSubject(sub)
    .setIssuer(ISSUER)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key);
}
