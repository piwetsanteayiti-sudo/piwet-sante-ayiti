import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AdminContext } from './request-context.js';
import { FALLBACK_LOCALE, localeFallbackChain, type Locale } from './locale.js';

/** États d'un contenu éditorial (cahier § 11.3, CHECK des migrations). */
export const CONTENT_STATUSES = ['draft', 'review', 'published', 'archived'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

/**
 * Langue de référence des contenus : celle des textes sources (le français)
 * et du repli. La matrice des permissions réserve à l'Éditeur et à
 * l'Administrateur la modification de ce texte de référence ; le Traducteur
 * gère les autres langues.
 */
export const REFERENCE_LOCALE: Locale = FALLBACK_LOCALE;

/** Message unique pour un contenu absent ou non publié (CLAUDE.md règle 2). */
export const NOT_FOUND_MESSAGE = 'Contenu introuvable';

export interface Localized {
  /** Langue effective du texte renvoyé. */
  locale: Locale;
  /** true si le texte n'est pas dans la langue demandée. */
  fallback: boolean;
}

/**
 * Choisit la traduction à afficher : langue demandée, puis français.
 * Renvoie null si aucune ne convient (le contenu n'est alors pas affiché).
 */
export function pickTranslation<T extends { locale: Locale }>(
  translations: T[] | null | undefined,
  requested: Locale,
): (T & Localized) | null {
  for (const locale of localeFallbackChain(requested)) {
    const found = translations?.find((t) => t.locale === locale);
    if (found) return { ...found, locale, fallback: locale !== requested };
  }
  return null;
}

/** Date courante au format attendu par PostgREST (filtre published_at <= now). */
export const nowIso = () => new Date().toISOString();

/**
 * Le Traducteur ne modifie pas le texte de référence (français) : il est
 * réservé à l'Éditeur et à l'Administrateur (matrice : « Modifier »).
 */
export function assertCanEditLocale(admin: AdminContext, locale: Locale): void {
  if (locale === REFERENCE_LOCALE && admin.role === 'translator') {
    throw new ForbiddenException('Accès refusé');
  }
}

/**
 * Archiver est réservé à l'Administrateur pour les contenus dont la matrice
 * des permissions le prévoit (À propos, domaines, services) ; publier et
 * dépublier restent ouverts à l'Éditeur.
 */
export function assertCanSetStatus(admin: AdminContext, status: ContentStatus): void {
  if (status === 'archived' && admin.role !== 'admin') throw new ForbiddenException('Accès refusé');
}

interface DatabaseError {
  code?: string;
}

/**
 * Traduit une erreur PostgREST en réponse HTTP sans en reprendre le message
 * (CLAUDE.md règle 4 : jamais de message brut de PostgreSQL).
 */
export function toHttpError(error: DatabaseError): Error {
  switch (error.code) {
    case '23505':
      return new ConflictException('Cette valeur est déjà utilisée');
    case '23503':
      return new ConflictException('Contenu lié introuvable ou encore utilisé');
    case '23502':
    case '23514':
    case '22001':
    case '22P02':
      return new BadRequestException('Valeur refusée');
    case 'PGRST116':
      return new NotFoundException(NOT_FOUND_MESSAGE);
    default:
      return new Error('Opération sur la base de données impossible');
  }
}
