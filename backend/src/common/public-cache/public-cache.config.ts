/**
 * Cache de lecture des contenus publics (M9, cahier § 18.4 : « cache de
 * lecture pour contenus publics stables ; invalidation à la publication »).
 */

/** Durée de vie d'une réponse en mémoire : 5 minutes. */
export const PUBLIC_CACHE_TTL_MS = 5 * 60_000;

/** Nombre maximal de réponses gardées (les plus anciennes sont retirées). */
export const PUBLIC_CACHE_MAX_ENTRIES = 1000;

/** En-tête envoyé au navigateur et aux éventuels CDN : 60 secondes. */
export const PUBLIC_CACHE_CONTROL = 'public, max-age=60';

/** Routes d'administration (préfixe global compris) : toute écriture vide le cache. */
export const ADMIN_PATH = /^\/api\/v1\/admin(\/|$)/;
