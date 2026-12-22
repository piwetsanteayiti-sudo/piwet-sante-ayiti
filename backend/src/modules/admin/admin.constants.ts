/**
 * Ressources renvoyées par les fonctions SQL d'administration (0009 :
 * private.admin_content_counts, private.translation_gaps).
 */
export const ADMIN_CONTENT_RESOURCES = [
  'pages',
  'about_values',
  'about_governance',
  'navigation',
  'expertise',
  'services',
  'publications',
  'news',
  'partnership_types',
  'partnership_axes',
  'founder',
] as const;
export type AdminContentResource = (typeof ADMIN_CONTENT_RESOURCES)[number];

/** Schéma des fonctions et tables privées (service_role seulement). */
export const PRIVATE_SCHEMA = 'private';

/** Débit des invitations (chaque invitation envoie un e-mail) : 10 par minute. */
export const USER_INVITE_THROTTLE = { limit: 10, ttl: 60_000 };
