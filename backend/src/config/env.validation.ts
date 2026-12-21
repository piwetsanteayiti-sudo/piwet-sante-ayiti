import { plainToInstance, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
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

  if (invalid.size > 0) {
    throw new Error(
      `Configuration invalide ou manquante : ${[...invalid].sort().join(', ')}. ` +
        'Voir backend/.env.example.',
    );
  }
  return env;
}
