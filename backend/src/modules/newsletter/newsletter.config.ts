/**
 * Infolettre (M8, cahier § 9) : constantes du module.
 */

/** Version du texte de consentement affiché à l'inscription (enregistrée avec l'inscription). */
export const CONSENT_VERSION = 'v1';

/** Jetons de confirmation et de désabonnement : 32 octets aléatoires (base64url, 43 caractères). */
export const TOKEN_BYTES = 32;
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Validité du lien de confirmation (doit correspondre à 0013 : 48 heures). */
export const CONFIRM_LINK_HOURS = 48;

/** Limites de débit renforcées (politique-securite.md § 9). */
export const SUBSCRIBE_THROTTLE = { limit: 5, ttl: 60_000 } as const;
export const TOKEN_THROTTLE = { limit: 10, ttl: 60_000 } as const;

/** Chemins des pages du site qui reçoivent les jetons (dans le fragment #jeton=…). */
export const CONFIRM_PAGE = 'infolettre/confirmation';
export const UNSUBSCRIBE_PAGE = 'infolettre/desabonnement';
