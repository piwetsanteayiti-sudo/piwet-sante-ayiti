import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsNotEmpty,
  IsString,
  IsUrl,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

/**
 * Variables d'environnement du backend, validées au démarrage.
 * Réf. : CLAUDE.md règle 4 ; politique-securite.md (secrets).
 * Les secrets ne viennent que de l'environnement ; aucune valeur par défaut
 * n'est donnée pour SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ni CORS_ORIGINS.
 */
export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3000;

  @IsUrl({ protocols: ['https', 'http'], require_protocol: true, require_tld: false })
  SUPABASE_URL: string;

  @IsString()
  @IsNotEmpty()
  SUPABASE_SERVICE_ROLE_KEY: string;

  /** Origines autorisées, séparées par des virgules. « * » est refusé. */
  @IsString()
  @IsNotEmpty()
  CORS_ORIGINS: string;

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  THROTTLE_TTL = 60000;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  THROTTLE_LIMIT = 100;

  /**
   * Nombre de proxys de confiance devant l'API (réglage « trust proxy »
   * d'Express) : 0 en local (adresse de la connexion), 1 derrière le
   * répartiteur de charge de l'hébergeur (Render), 2 si le proxy Cloudflare
   * est activé en plus. Sert à la limite de débit par adresse IP. Trop élevé,
   * un visiteur pourrait choisir son adresse avec l'en-tête X-Forwarded-For.
   */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3)
  TRUST_PROXY = 0;

  /**
   * Infolettre (M8) : désactivée par défaut, tant que l'institution ne l'a pas
   * validée et n'a pas fourni son SMTP. Désactivée, ses routes publiques
   * répondent 404 et aucun e-mail n'est envoyé.
   */
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  NEWSLETTER_ENABLED = false;

  /**
   * Serveur d'envoi (secret) : smtp://utilisateur:motdepasse@hôte:587
   * (STARTTLS exigé) ou smtps://…:465. Obligatoire si l'infolettre est active.
   */
  @IsOptional()
  @IsString()
  SMTP_URL?: string;

  /** Expéditeur vérifié, par exemple « PIWÈT SANTE AYITI <infolettre@domaine> ». */
  @IsOptional()
  @IsString()
  MAIL_FROM?: string;

  /** Plafond quotidien d'e-mails de confirmation (contre le bombardement d'adresses). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  NEWSLETTER_DAILY_CAP = 200;
}

/** Adresse d'expéditeur : « Nom <adresse> » ou adresse seule, sans retour à la ligne. */
const MAIL_FROM_PATTERN = /^(?:[^<>\r\n]{1,100}<[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+>|[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+)$/;

/** URL SMTP : smtp:// ou smtps://, avec un hôte. En production, pas de serveur local. */
function isValidSmtpUrl(value: string | undefined, production: boolean): boolean {
  if (!value) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (!['smtp:', 'smtps:'].includes(url.protocol) || !url.hostname) return false;
  return !(production && ['localhost', '127.0.0.1', '::1'].includes(url.hostname));
}

/** Découpe CORS_ORIGINS en une liste d'origines non vides. */
export function parseCorsOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isValidOrigin(origin: string, production: boolean): boolean {
  if (origin === '*') return false;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const allowed = production ? ['https:'] : ['https:', 'http:'];
  // Une origine n'a ni chemin, ni requête, ni fragment.
  return allowed.includes(url.protocol) && url.origin === origin;
}

/**
 * Valide l'environnement. Le message d'erreur ne cite que les NOMS des
 * variables invalides, jamais leurs valeurs (qui peuvent être des secrets).
 */
export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });

  const invalid = new Set(validateSync(env).map((error) => error.property));

  const production = env.NODE_ENV === NodeEnv.Production;
  if (!invalid.has('SUPABASE_URL') && production && !env.SUPABASE_URL.startsWith('https://')) {
    invalid.add('SUPABASE_URL');
  }
  if (!invalid.has('CORS_ORIGINS')) {
    const origins = parseCorsOrigins(env.CORS_ORIGINS);
    if (origins.length === 0 || !origins.every((o) => isValidOrigin(o, production))) {
      invalid.add('CORS_ORIGINS');
    }
  }

  if (env.NEWSLETTER_ENABLED) {
    if (!isValidSmtpUrl(env.SMTP_URL, production)) invalid.add('SMTP_URL');
    if (!env.MAIL_FROM || !MAIL_FROM_PATTERN.test(env.MAIL_FROM.trim())) invalid.add('MAIL_FROM');
  }

  if (invalid.size > 0) {
    throw new Error(
      `Configuration invalide ou manquante : ${[...invalid].sort().join(', ')}. ` +
        'Voir backend/.env.example.',
    );
  }
  return env;
}
