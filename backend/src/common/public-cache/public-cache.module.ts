import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { PublicCacheInvalidationInterceptor } from './public-cache-invalidation.interceptor.js';
import { PublicCacheInterceptor } from './public-cache.interceptor.js';
import { PublicCacheService } from './public-cache.service.js';

/** Cache de lecture des contenus publics et son invalidation (M9). */
@Global()
@Module({
  providers: [
    { provide: PublicCacheService, useFactory: () => new PublicCacheService() },
    PublicCacheInterceptor,
    { provide: APP_INTERCEPTOR, useClass: PublicCacheInvalidationInterceptor },
  ],
  exports: [PublicCacheService, PublicCacheInterceptor],
})
export class PublicCacheModule {}
