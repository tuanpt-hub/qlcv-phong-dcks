import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../dist/src/app.module';

describe('Admin User Management & Granular Permissions E2E Suite', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const createdUserIds: string[] = [];

  async function loginAs(
    username: string,
    password = 'Dcks@2026',
  ): Promise<{ token: string; user: any }> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username, password })
      .expect(201);
    return { token: res.body.accessToken, user: res.body.user };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();

    prisma = new PrismaClient();
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
    await app.close();
  });

  it('blocks non-admin roles (PP, CV, LDS) with 403 and lets TP create, adjust permissions live, reset password, and soft-disable users', async () => {
    const tp = await loginAs('thanhnv.sct');
    const pp = await loginAs('chungnd.sct');
    const cv = await loginAs('anhdx.sct');
    const lds = await loginAs('lanhdaoso.sct');

    // Non-admins receive 403 Forbidden
    for (const actor of [pp, cv, lds]) {
      const listRes = await request(app.getHttpServer())
        .get('/api/users/admin')
        .set('Authorization', `Bearer ${actor.token}`);
      expect(listRes.status).toBe(403);
    }

    // TP cannot self-disable
    const selfDisable = await request(app.getHttpServer())
      .post(`/api/users/${tp.user.id}/toggle-active`)
      .set('Authorization', `Bearer ${tp.token}`);
    expect(selfDisable.status).toBe(400);

    // TP creates a new CV user with custom granular permissionOverrides
    const uname = `test_cv_${Date.now().toString().slice(-5)}`;
    const createRes = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        username: uname,
        password: 'NewUser@2026',
        fullName: 'Nguyễn Văn Thử Nghiệm',
        email: `${uname}@sct.thanhhoa.gov.vn`,
        systemRole: 'CV',
        officialTitle: 'Chuyên viên',
        areaSummary: 'Địa bàn thử nghiệm',
        permissionOverrides: {
          import_eoffice: true, // Granted above default CV role
          edit_mine: false, // Revoked below default CV role
        },
      })
      .expect(201);
    const newUserId = createRes.body.id;
    createdUserIds.push(newUserId);

    // New user logs in and immediately inherits granular overrides
    const newUser = await loginAs(uname, 'NewUser@2026');
    expect(newUser.user.permissionOverrides.import_eoffice).toBe(true);
    expect(newUser.user.permissionOverrides.edit_mine).toBe(false);

    // Granted override works: CV can preview eOffice
    const eofficeOk = await request(app.getHttpServer())
      .post('/api/eoffice/preview')
      .set('Authorization', `Bearer ${newUser.token}`)
      .send({ rows: [{ T: 'Nhiệm vụ thử' }], mapping: { titleCol: 'T' } });
    expect(eofficeOk.status).toBe(201);

    // Revoked override blocks: CV cannot edit/create mine
    const mineBlocked = await request(app.getHttpServer())
      .post('/api/mines')
      .set('Authorization', `Bearer ${newUser.token}`)
      .send({ name: 'Mỏ test', mineralType: 'Đất', commune: 'Cẩm Thủy' });
    expect(mineBlocked.status).toBe(403);

    // TP adjusts existing user: promotes to PP & clears custom overrides -> immediate effect without re-login!
    await request(app.getHttpServer())
      .patch(`/api/users/${newUserId}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        systemRole: 'PP',
        officialTitle: 'Phó trưởng phòng',
        permissionOverrides: {},
      })
      .expect(200);

    // Same JWT immediately reflects updated permissions (eOffice now 403 as normal PP, /me shows PP)
    const meAfter = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${newUser.token}`)
      .expect(200);
    expect(meAfter.body.systemRole).toBe('PP');

    const eofficeNowBlocked = await request(app.getHttpServer())
      .post('/api/eoffice/preview')
      .set('Authorization', `Bearer ${newUser.token}`)
      .send({ rows: [{ T: 'Nhiệm vụ thử' }], mapping: { titleCol: 'T' } });
    expect(eofficeNowBlocked.status).toBe(403);

    // Self-service profile: user updates own avatar, validates invalid format 400, and self-changes password
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await request(app.getHttpServer())
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${newUser.token}`)
      .send({ avatarUrl: 'javascript:alert(1)' })
      .expect(400);

    const profRes = await request(app.getHttpServer())
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${newUser.token}`)
      .send({ avatarUrl: tinyPng, phoneZalo: '0912345678' })
      .expect(200);
    expect(profRes.body.avatarUrl).toBe(tinyPng);

    const meWithAvatar = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${newUser.token}`)
      .expect(200);
    expect(meWithAvatar.body.avatarUrl).toBe(tinyPng);
    expect(meWithAvatar.body.phoneZalo).toBe('0912345678');

    await request(app.getHttpServer())
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${newUser.token}`)
      .send({ currentPassword: 'WrongPassword@1', newPassword: 'SelfNew@2026' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${newUser.token}`)
      .send({ currentPassword: 'NewUser@2026', newPassword: 'SelfNew@2026' })
      .expect(201);
    await loginAs(uname, 'SelfNew@2026');

    // TP resets password
    await request(app.getHttpServer())
      .post(`/api/users/${newUserId}/reset-password`)
      .set('Authorization', `Bearer ${tp.token}`)
      .send({ newPassword: 'ResetOk@2026' })
      .expect(201);
    await loginAs(uname, 'ResetOk@2026');

    // TP disables (soft-removes) user -> immediately rejected on /me and login
    const disRes = await request(app.getHttpServer())
      .post(`/api/users/${newUserId}/toggle-active`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(201);
    expect(disRes.body.isActive).toBe(false);

    const meDisabled = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${newUser.token}`);
    expect(meDisabled.status).toBe(401);

    const loginDisabled = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: uname, password: 'ResetOk@2026' });
    expect(loginDisabled.status).toBe(401);
  });
});
