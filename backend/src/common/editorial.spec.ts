import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { assertCanEditLocale, pickTranslation, toHttpError } from './editorial.js';
import { sanitizeRichText } from './sanitize.js';

describe('pickTranslation', () => {
  const translations = [
    { locale: 'fr' as const, title: 'Accueil' },
    { locale: 'ht' as const, title: 'Akèy' },
  ];

  it('prend la langue demandée', () => {
    expect(pickTranslation(translations, 'ht')).toEqual({ locale: 'ht', title: 'Akèy', fallback: false });
  });

  it('se replie sur le français, jamais sur une autre langue', () => {
    expect(pickTranslation(translations, 'es')).toEqual({ locale: 'fr', title: 'Accueil', fallback: true });
    expect(pickTranslation([{ locale: 'ht' as const, title: 'Akèy' }], 'en')).toBeNull();
  });

  it('renvoie null sans traduction', () => {
    expect(pickTranslation([], 'fr')).toBeNull();
    expect(pickTranslation(undefined, 'fr')).toBeNull();
  });
});

describe('assertCanEditLocale', () => {
  const admin = (role: 'admin' | 'editor' | 'translator') => ({ profileId: 'p', userId: 'u', role });

  it('réserve le texte de référence (FR) à l’éditeur et à l’administrateur', () => {
    expect(() => assertCanEditLocale(admin('translator'), 'fr')).toThrow(ForbiddenException);
    expect(() => assertCanEditLocale(admin('editor'), 'fr')).not.toThrow();
    expect(() => assertCanEditLocale(admin('translator'), 'ht')).not.toThrow();
  });
});

describe('toHttpError', () => {
  it.each([
    ['23505', ConflictException],
    ['23503', ConflictException],
    ['23502', BadRequestException],
    ['23514', BadRequestException],
    ['PGRST116', NotFoundException],
  ])('code %s → %s', (code, type) => {
    expect(toHttpError({ code })).toBeInstanceOf(type);
  });

  it('erreur inconnue → erreur générique (500), sans le message de la base', () => {
    const error = toHttpError({ code: 'XX000' });
    expect(error).not.toBeInstanceOf(ConflictException);
    expect(error.message).toBe('Opération sur la base de données impossible');
  });
});

describe('sanitizeRichText (CLAUDE.md règle 5)', () => {
  it.each([
    ['<script>alert(1)</script><p>ok</p>', '<p>ok</p>'],
    ['<p style="color:red" onclick="x()">ok</p>', '<p>ok</p>'],
    ['<img src=x onerror=alert(1)><iframe src="https://x"></iframe>', null],
    ['<a href="http://exemple.org">x</a>', '<a rel="noopener noreferrer" target="_blank">x</a>'],
    ['<a href="//exemple.org">x</a>', '<a rel="noopener noreferrer" target="_blank">x</a>'],
    ['<svg><use href="data:x"/></svg>', null],
    ['<h2>Titre</h2><ul><li><strong>a</strong></li></ul>', '<h2>Titre</h2><ul><li><strong>a</strong></li></ul>'],
  ])('%s', (input, expected) => {
    expect(sanitizeRichText(input)).toBe(expected);
  });

  it('garde null et vide en null', () => {
    expect(sanitizeRichText(null)).toBeNull();
    expect(sanitizeRichText('   ')).toBeNull();
  });
});
