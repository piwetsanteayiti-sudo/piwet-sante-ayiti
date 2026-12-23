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
    expect(env.TRUST_PROXY).toBe(0);
  });

  it('TRUST_PROXY : nombre de proxys de confiance, de 0 à 3', () => {
    expect(validateEnv({ ...valid, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    expect(validateEnv({ ...valid, TRUST_PROXY: '2' }).TRUST_PROXY).toBe(2);
    for (const bad of ['-1', '4', 'true', 'abc', '1.5']) {
      expect(() => validateEnv({ ...valid, TRUST_PROXY: bad })).toThrow('TRUST_PROXY');
    }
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

describe('validateEnv : infolettre (M8)', () => {
  const smtp = { NEWSLETTER_ENABLED: 'true', SMTP_URL: 'smtp://user:secret@smtp.exemple.org:587', MAIL_FROM: 'PIWÈT SANTE AYITI <infolettre@exemple.org>' };

  it('désactivée par défaut, sans SMTP exigé ; plafond quotidien par défaut 200', () => {
    const env = validateEnv(valid);
    expect(env.NEWSLETTER_ENABLED).toBe(false);
    expect(env.NEWSLETTER_DAILY_CAP).toBe(200);
    expect(validateEnv({ ...valid, NEWSLETTER_ENABLED: 'false' }).NEWSLETTER_ENABLED).toBe(false);
  });

  it('activée : accepte smtp:// et smtps:// avec un expéditeur valide', () => {
    expect(validateEnv({ ...valid, ...smtp }).NEWSLETTER_ENABLED).toBe(true);
    expect(validateEnv({ ...valid, ...smtp, SMTP_URL: 'smtps://u:p@smtp.exemple.org:465', MAIL_FROM: 'a@b.org' }).NEWSLETTER_ENABLED).toBe(true);
    expect(validateEnv({ ...valid, ...smtp, SMTP_URL: 'smtp://127.0.0.1:54325' }).NEWSLETTER_ENABLED).toBe(true);
  });

  it.each([
    ['SMTP_URL', { SMTP_URL: undefined }],
    ['SMTP_URL', { SMTP_URL: 'https://smtp.exemple.org' }],
    ['SMTP_URL', { SMTP_URL: 'pas une url' }],
    ['MAIL_FROM', { MAIL_FROM: undefined }],
    ['MAIL_FROM', { MAIL_FROM: 'sans-arobase' }],
    ['MAIL_FROM', { MAIL_FROM: 'Nom <a@b.org>\r\nBcc: x@y.org' }],
  ])('activée : refuse un %s invalide', (name, override) => {
    expect(() => validateEnv({ ...valid, ...smtp, ...override })).toThrow(name);
  });

  it('production : refuse un serveur SMTP local et ne cite jamais le mot de passe', () => {
    const prod = { ...valid, NODE_ENV: 'production', SUPABASE_URL: 'https://p.supabase.co', CORS_ORIGINS: 'https://piwet.org' };
    try {
      validateEnv({ ...prod, ...smtp, SMTP_URL: 'smtp://user:motdepasse-secret@localhost:25' });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).toContain('SMTP_URL');
      expect((error as Error).message).not.toContain('motdepasse-secret');
    }
  });

  it('borne le plafond quotidien', () => {
    expect(() => validateEnv({ ...valid, NEWSLETTER_DAILY_CAP: '0' })).toThrow('NEWSLETTER_DAILY_CAP');
    expect(() => validateEnv({ ...valid, NEWSLETTER_DAILY_CAP: '20000' })).toThrow('NEWSLETTER_DAILY_CAP');
  });
});
