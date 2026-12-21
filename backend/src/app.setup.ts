import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { requestIdMiddleware } from './common/request-context.js';
import { parseCorsOrigins } from './config/env.validation.js';

/**
 * Configuration HTTP commune à main.ts et aux tests e2e, pour que les tests
 * vérifient exactement ce qui tourne en production.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  app.use(requestIdMiddleware);
  // API JSON : la CSP par défaut de helmet convient (aucune page HTML servie).
  app.use(helmet());

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  // CORS limité aux origines déclarées ; jeton Bearer, donc pas de cookies
  // (credentials: false, threat-model § 6).
  app.enableCors({
    origin: parseCorsOrigins(config.getOrThrow<string>('CORS_ORIGINS')),
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });
}
