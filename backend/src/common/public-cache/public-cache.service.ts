import { Injectable } from '@nestjs/common';
import { PUBLIC_CACHE_MAX_ENTRIES, PUBLIC_CACHE_TTL_MS } from './public-cache.config.js';

interface Entry {
  expiresAt: number;
  /** Réponse sérialisée : chaque lecture renvoie une copie neuve. */
  body: string;
}

/**
 * Réponses des routes publiques de lecture, en mémoire du processus.
 * Bornée en durée (5 min) et en taille (1000 entrées) ; vidée entièrement à
 * chaque écriture d'administration (PublicCacheInvalidationInterceptor).
 * Ne contient que des contenus publics : les routes d'administration, la
 * recherche, le contact et toute requête portant un jeton ne passent jamais
 * par ce cache.
 *
 * Limite connue : le cache est propre à chaque instance de l'API ; avec
 * plusieurs instances, une instance qui n'a pas reçu l'écriture sert
 * l'ancienne version au plus 5 minutes.
 */
@Injectable()
export class PublicCacheService {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly now: () => number = Date.now) {}

  get(key: string): unknown {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return JSON.parse(entry.body) as unknown;
  }

  set(key: string, value: unknown): void {
    if (value === undefined) return;
    this.entries.delete(key);
    while (this.entries.size >= PUBLIC_CACHE_MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
    this.entries.set(key, { expiresAt: this.now() + PUBLIC_CACHE_TTL_MS, body: JSON.stringify(value) });
  }

  clear(): void {
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}
