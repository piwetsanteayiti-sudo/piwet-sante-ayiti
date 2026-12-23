import { createHash, randomBytes } from 'node:crypto';
import { TOKEN_BYTES } from './newsletter.config.js';

/** Jeton aléatoire envoyé par e-mail (base64url, 43 caractères). Jamais stocké. */
export function newToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** Empreinte SHA-256 (hexadécimal) : seule forme stockée en base (0013). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
