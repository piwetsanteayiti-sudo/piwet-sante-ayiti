import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, of, tap } from 'rxjs';
import { PUBLIC_CACHE_CONTROL } from './public-cache.config.js';
import { PublicCacheService } from './public-cache.service.js';

/** Clé : chemin et paramètres de requête triés (une même page = une même clé). */
export function cacheKey(req: Request): string {
  const url = new URL(req.originalUrl ?? req.url, 'http://cache.local');
  const params = [...url.searchParams.entries()].sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
  return `${url.pathname}?${new URLSearchParams(params).toString()}`;
}

/**
 * Cache de lecture des routes publiques (M9) : à poser sur les contrôleurs
 * publics de contenu seulement. S'exécute après les guards (limite de débit
 * et authentification toujours appliquées) et avant la validation : une
 * réponse n'est gardée qu'après une exécution réussie, donc jamais pour une
 * requête refusée (400) ou un contenu introuvable (404). Les requêtes qui
 * portent un en-tête Authorization ne sont ni servies ni gardées.
 */
@Injectable()
export class PublicCacheInterceptor implements NestInterceptor {
  constructor(private readonly cache: PublicCacheService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    if (req.method !== 'GET' || req.headers.authorization) return next.handle();

    const key = cacheKey(req);
    const cached = this.cache.get(key);
    // En-tête posé sur les réponses réussies seulement : un 404 ou un 400 ne
    // doit pas être gardé par le navigateur.
    if (cached !== undefined) {
      res.setHeader('Cache-Control', PUBLIC_CACHE_CONTROL);
      return of(cached);
    }
    return next.handle().pipe(
      tap((body) => {
        this.cache.set(key, body);
        res.setHeader('Cache-Control', PUBLIC_CACHE_CONTROL);
      }),
    );
  }
}
