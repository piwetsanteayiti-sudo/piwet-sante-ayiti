import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable, finalize } from 'rxjs';
import { ADMIN_PATH } from './public-cache.config.js';
import { PublicCacheService } from './public-cache.service.js';

/**
 * Intercepteur global (M9) : après toute écriture d'administration
 * (POST, PUT, PATCH, DELETE sur /api/v1/admin/*), le cache public est vidé,
 * que l'écriture réussisse ou échoue (une écriture interrompue a pu changer
 * une partie des données). Publier, dépublier, archiver ou modifier un
 * contenu est donc visible dès la requête suivante sur l'instance concernée.
 */
@Injectable()
export class PublicCacheInvalidationInterceptor implements NestInterceptor {
  constructor(private readonly cache: PublicCacheService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Request>();
    const path = (req.originalUrl ?? req.url ?? '').split('?')[0];
    if (req.method === 'GET' || req.method === 'HEAD' || !ADMIN_PATH.test(path)) return next.handle();
    return next.handle().pipe(finalize(() => this.cache.clear()));
  }
}
