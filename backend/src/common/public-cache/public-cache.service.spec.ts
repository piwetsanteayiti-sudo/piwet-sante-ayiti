import type { Request } from 'express';
import { cacheKey } from './public-cache.interceptor.js';
import { PUBLIC_CACHE_MAX_ENTRIES, PUBLIC_CACHE_TTL_MS } from './public-cache.config.js';
import { PublicCacheService } from './public-cache.service.js';

describe('PublicCacheService', () => {
  it('rend une copie neuve à chaque lecture, puis expire après 5 minutes', () => {
    let now = 1_000;
    const cache = new PublicCacheService(() => now);
    const value = { titre: 'Santé', liste: [1] };
    cache.set('/a', value);
    const first = cache.get('/a') as typeof value;
    expect(first).toEqual(value);
    first.liste.push(2);
    expect(cache.get('/a')).toEqual({ titre: 'Santé', liste: [1] });
    now += PUBLIC_CACHE_TTL_MS;
    expect(cache.get('/a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('borne le nombre d’entrées en retirant les plus anciennes, et se vide entièrement', () => {
    const cache = new PublicCacheService();
    for (let i = 0; i <= PUBLIC_CACHE_MAX_ENTRIES; i++) cache.set(`/p/${i}`, i);
    expect(cache.size).toBe(PUBLIC_CACHE_MAX_ENTRIES);
    expect(cache.get('/p/0')).toBeUndefined();
    expect(cache.get(`/p/${PUBLIC_CACHE_MAX_ENTRIES}`)).toBe(PUBLIC_CACHE_MAX_ENTRIES);
    cache.clear();
    expect(cache.size).toBe(0);
  });

  it('ignore une réponse vide', () => {
    const cache = new PublicCacheService();
    cache.set('/vide', undefined);
    expect(cache.size).toBe(0);
  });

  it('clé : chemin et paramètres triés', () => {
    const req = (originalUrl: string) => ({ originalUrl, url: originalUrl }) as Request;
    expect(cacheKey(req('/api/v1/news?page=2&locale=fr'))).toBe(cacheKey(req('/api/v1/news?locale=fr&page=2')));
    expect(cacheKey(req('/api/v1/news?locale=fr'))).not.toBe(cacheKey(req('/api/v1/news?locale=ht')));
    expect(cacheKey(req('/api/v1/news'))).toBe('/api/v1/news?');
  });
});
