import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import type { NestNodeApplication } from '@nestjs/platform-node';
import request from 'supertest';
import { NodeRouteAdapter } from '@core/infrastructure/http/node-route-adapter';
import { ProblemDetailsMapper } from '@core/errors/mappers/rfc-9457-problem-details.mapper';
import {
  registerHttpFallback,
  registerMethodNotAllowed,
} from '@core/infrastructure/http/http-fallback';
import { AppModule } from '../src/app.module';
import { PostgresClient } from '../src/database/infrastructure/postgres/client/postgres.client';

describe('HTTP Contract & RFC 9110 / RFC 9457 (e2e)', () => {
  let app: NestNodeApplication;

  beforeAll(async () => {
    process.env.NODE_ENV = 'development';
    process.env.PORT = '3000';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PostgresClient)
      .useValue({
        query: async () => ({ rows: [], rowCount: 0 }),
        transaction: async <T>(fn: (c: unknown) => Promise<T>) =>
          fn({ query: async () => ({ rows: [], rowCount: 0 }) }),
        onApplicationShutdown: async () => undefined,
      })
      .compile();

    app = moduleRef.createNestApplication<NestNodeApplication>(new NodeRouteAdapter());
    app.setGlobalPrefix('api');
    registerMethodNotAllowed(app, app.get(ProblemDetailsMapper));
    await app.init();
    registerHttpFallback(app, app.get(ProblemDetailsMapper));
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('GET /api/health/live responde 200 { status: "ok" }', async () => {
    const res = await request(app.getHttpServer()).get('/api/health/live');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /api/version responde 200 con metadatos de versión', async () => {
    const res = await request(app.getHttpServer()).get('/api/version');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('version');
    expect(res.body).toHaveProperty('uptime');
  });

  it('GET /api/expedientes sin token responde 401 RFC 9457 + WWW-Authenticate: Bearer', async () => {
    const res = await request(app.getHttpServer()).get('/api/expedientes');
    expect(res.status).toBe(401);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.headers['www-authenticate']).toContain('Bearer');
    expect(res.body.type).toBe('https://agd.negroprimero.local/errors/unauthorized');
  });

  it('POST /api/auth/login con body inválido responde 422 RFC 9457 con invalid-params', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: '123', extraUnknownField: true });

    expect(res.status).toBe(422);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.type).toBe('https://agd.negroprimero.local/errors/validation-error');
    expect(Array.isArray(res.body['invalid-params'])).toBe(true);
  });

  it('GET /api/ruta-que-no-existe responde 404 RFC 9457 resource-not-found', async () => {
    const res = await request(app.getHttpServer()).get('/api/ruta-que-no-existe');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.type).toBe('https://agd.negroprimero.local/errors/resource-not-found');
  });

  it('DELETE /api/health/live responde 405 RFC 9110 method-not-allowed + Allow', async () => {
    const res = await request(app.getHttpServer()).delete('/api/health/live');
    expect(res.status).toBe(405);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.headers.allow).toBeDefined();
    expect(res.body.type).toBe('https://agd.negroprimero.local/errors/method-not-allowed');
  });
});
