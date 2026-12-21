import 'reflect-metadata';
import { parseCorsOrigins, validateEnv } from './env.validation.js';

const valid = {
  NODE_ENV: 'development',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'cle-factice',
  CORS_ORIGINS: 'http://localhost:5173',
};

describe('validateEnv', () => {
  it('accepte une configuration valide et applique les valeurs par défaut', () => {
    const env = validateEnv(valid);
    expect(env.PORT).toBe(3000);
    expect(env.THROTTLE_TTL).toBe(60000);
    expect(env.THROTTLE_LIMIT).toBe(100);
  });

  it('convertit les nombres fournis sous forme de texte', () => {
    expect(validateEnv({ ...valid, PORT: '8080' }).PORT).toBe(8080);
  });

  it.each(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'CORS_ORIGINS'])(
    'refuse de démarrer sans %s',
    (name) => {
      const env: Record<string, unknown> = { ...valid };
      delete env[name];
      expect(() => validateEnv(env)).toThrow(name);
    },
  );

  it('ne cite jamais la valeur d’un secret dans le message d’erreur', () => {
    const secret = 'valeur-tres-secrete';
    try {
      validateEnv({ ...valid, SUPABASE_SERVICE_ROLE_KEY: secret, PORT: 'abc' });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).toContain('PORT');
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it.each([
    ['*', 'joker'],
    ['http://localhost:5173/chemin', 'origine avec chemin'],
    ['pas-une-url', 'texte libre'],
  ])('refuse CORS_ORIGINS=%s (%s)', (origins) => {
    expect(() => validateEnv({ ...valid, CORS_ORIGINS: origins })).toThrow('CORS_ORIGINS');
  });

  it('exige https en production pour SUPABASE_URL et les origines', () => {
    const prod = {
      ...valid,
      NODE_ENV: 'production',
      SUPABASE_URL: 'https://projet.supabase.co',
      CORS_ORIGINS: 'https://piwetsanteayiti.org',
    };
    expect(() => validateEnv(prod)).not.toThrow();
    expect(() => validateEnv({ ...prod, SUPABASE_URL: 'http://projet.supabase.co' })).toThrow(
      'SUPABASE_URL',
    );
    expect(() => validateEnv({ ...prod, CORS_ORIGINS: 'http://piwetsanteayiti.org' })).toThrow(
      'CORS_ORIGINS',
    );
  });
});

describe('parseCorsOrigins', () => {
  it('découpe et nettoie la liste', () => {
    expect(parseCorsOrigins(' https://a.org , ,https://b.org ')).toEqual([
      'https://a.org',
      'https://b.org',
    ]);
  });
});
