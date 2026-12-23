import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthModule } from './auth/auth.module.js';
import { RolesGuard } from './auth/roles.guard.js';
import { validateEnv } from './config/env.validation.js';
import { PublicCacheModule } from './common/public-cache/public-cache.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { AboutModule } from './modules/about/about.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { ContactModule } from './modules/contact/contact.module.js';
import { ContentModule } from './modules/content/content.module.js';
import { ExpertiseModule } from './modules/expertise/expertise.module.js';
import { FounderModule } from './modules/founder/founder.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { NewsModule } from './modules/news/news.module.js';
import { NewsletterModule } from './modules/newsletter/newsletter.module.js';
import { PartnershipsModule } from './modules/partnerships/partnerships.module.js';
import { PublicationsModule } from './modules/publications/publications.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { ServicesModule } from './modules/services/services.module.js';

@Module({
  imports: [
    // Variables d'environnement validées au démarrage : l'application refuse
    // de démarrer si l'une manque ou est invalide.
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // Limitation de débit globale : THROTTLE_LIMIT requêtes par fenêtre de
    // THROTTLE_TTL millisecondes, par adresse IP.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.getOrThrow<number>('THROTTLE_TTL'),
          limit: config.getOrThrow<number>('THROTTLE_LIMIT'),
        },
      ],
    }),
    DatabaseModule,
    PublicCacheModule,
    AuthModule,
    AuditModule,
    HealthModule,
    ContentModule,
    AboutModule,
    FounderModule,
    ExpertiseModule,
    ServicesModule,
    MediaModule,
    PublicationsModule,
    NewsModule,
    PartnershipsModule,
    ContactModule,
    NewsletterModule,
    SearchModule,
    AdminModule,
  ],
  providers: [
    // Ordre d'exécution : limitation de débit → authentification → rôles.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_GUARD, useExisting: RolesGuard },
  ],
})
export class AppModule {}
