import 'reflect-metadata';
import { Controller, Get, INestApplication, Req } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from './app.setup.js';

/** Renvoie l'adresse du visiteur telle que la voit la limite de débit (req.ip). */
@Controller('ip')
class IpController {
  @Get()
  ip(@Req() req: Request): { ip: string | undefined } {
    return { ip: req.ip };
  }
}

async function appWith(trustProxy: number): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        ignoreEnvFile: true,
        load: [() => ({ CORS_ORIGINS: 'http://localhost:5173', TRUST_PROXY: trustProxy })],
      }),
    ],
    controllers: [IpController],
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return app;
}

describe('configureApp : adresse du visiteur derrière un proxy (TRUST_PROXY)', () => {
  let app: INestApplication<App> | undefined;
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('0 (par défaut) : X-Forwarded-For ignoré, un visiteur ne peut pas choisir son adresse', async () => {
    app = await appWith(0);
    const res = await request(app.getHttpServer()).get('/api/v1/ip').set('X-Forwarded-For', '203.0.113.7');
    expect(res.body.ip).not.toBe('203.0.113.7');
  });

  it('1 (Render) : adresse ajoutée par le proxy, pas celle que le visiteur a mise devant', async () => {
    app = await appWith(1);
    const res = await request(app.getHttpServer())
      .get('/api/v1/ip')
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.7');
    expect(res.body.ip).toBe('203.0.113.7');
  });

  it('2 (Cloudflare puis Render) : adresse transmise par Cloudflare', async () => {
    app = await appWith(2);
    const res = await request(app.getHttpServer())
      .get('/api/v1/ip')
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.7, 192.0.2.10');
    expect(res.body.ip).toBe('203.0.113.7');
  });
});
