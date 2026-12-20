import 'reflect-metadata';
import http from 'node:http';
import { describe, expect, it } from 'vitest';
import request from 'supertest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const vercelHandler = require('../api/index.js');

describe('Vercel Serverless Entrypoint Verification (apps/api/api/index.js)', () => {
  const server = http.createServer((req, res) => vercelHandler(req, res));

  it('serves root status, /api/health, /api/auth/login, and secures /api/notifications/cron-sweep via CRON_SECRET', async () => {
    const rootRes = await request(server).get('/').expect(200);
    expect(rootRes.body.status).toBe('ok');

    const healthRes = await request(server).get('/api/health').expect(200);
    expect(healthRes.body.service).toBe('qlcv-phong-dcks-api');

    const loginRes = await request(server)
      .post('/api/auth/login')
      .send({ username: 'thanhnv.sct', password: 'Dcks@2026' })
      .expect(201);
    expect(loginRes.body.accessToken).toBeTruthy();

    // Cron endpoint rejects missing/wrong secret
    await request(server).get('/api/notifications/cron-sweep').expect(401);

    // Cron endpoint succeeds with valid CRON_SECRET
    process.env.CRON_SECRET = 'test-cron-secret-qlcv';
    const cronRes = await request(server)
      .get('/api/notifications/cron-sweep')
      .set('Authorization', 'Bearer test-cron-secret-qlcv')
      .expect(200);
    expect(typeof cronRes.body.totalNotificationsCreated).toBe('number');
  });
});
