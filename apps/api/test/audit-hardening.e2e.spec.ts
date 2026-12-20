import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../dist/src/app.module';

describe('Security, Logic & Performance Audit Hardening E2E Suite', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const createdTaskIds: string[] = [];
  const createdMineIds: string[] = [];
  const createdDelegationIds: string[] = [];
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
    if (createdTaskIds.length > 0) {
      await prisma.task.deleteMany({ where: { id: { in: createdTaskIds } } });
    }
    if (createdMineIds.length > 0) {
      await prisma.mine.deleteMany({ where: { id: { in: createdMineIds } } });
    }
    if (createdDelegationIds.length > 0) {
      await prisma.delegation.deleteMany({
        where: { id: { in: createdDelegationIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
    await app.close();
  });

  it('blocks CV from extending dueDate or stripping teamId on assigned task (anti deadline/approval bypass)', async () => {
    const tp = await loginAs('thanhnv.sct');
    const cvAnh = await loginAs('anhdx.sct');
    const team3 = await prisma.team.findFirstOrThrow({
      where: { name: { contains: 'Tổ 3' } },
    });

    const created = await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        title: 'Audit test task assigned to CV',
        ownerId: cvAnh.user.id,
        teamId: team3.id,
        dueDate: '2026-12-26T17:00:00+07:00',
      })
      .expect(201);
    createdTaskIds.push(created.body.id);

    // CV cannot extend own dueDate -> 403
    const extendRes = await request(app.getHttpServer())
      .patch(`/api/tasks/${created.body.id}`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({ dueDate: '2027-06-01T17:00:00+07:00' });
    expect(extendRes.status).toBe(403);

    // CV cannot remove teamId to skip WAIT_TT -> 403
    const stripTeamRes = await request(app.getHttpServer())
      .patch(`/api/tasks/${created.body.id}`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({ teamId: null });
    expect(stripTeamRes.status).toBe(403);

    // CV CAN still update execution progress -> 200
    const progRes = await request(app.getHttpServer())
      .patch(`/api/tasks/${created.body.id}`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({ progressPct: 50, note: 'Đang xử lý đúng tiến độ' })
      .expect(200);
    expect(progRes.body.progressPct).toBe(50);
  });

  it('auto-activates due SCHEDULED delegations in JwtStrategy and blocks overlapping delegations', async () => {
    const tp = await loginAs('thanhnv.sct');
    const ppChung = await loginAs('chungnd.sct');

    // Insert a SCHEDULED delegation whose startsAt has already passed (simulates scheduled start arriving)
    const del = await prisma.delegation.create({
      data: {
        delegatorId: tp.user.id,
        delegateeId: ppChung.user.id,
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 86_400_000),
        reason: 'Audit test auto-activation of SCHEDULED delegation',
        permissions: { assign: true, approve: false, schedule: false, reports: false },
        status: 'SCHEDULED',
      },
    });
    createdDelegationIds.push(del.id);

    // PP immediately gets PP_DEL without anyone opening /delegations first
    const meRes = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${ppChung.token}`)
      .expect(200);
    expect(meRes.body.effectiveRole).toBe('PP_DEL');
    expect(meRes.body.activeDelegation?.permissions?.assign).toBe(true);

    // Overlapping delegation for same PP is rejected with 400
    const overlapRes = await request(app.getHttpServer())
      .post('/api/delegations')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        delegateeId: ppChung.user.id,
        startsAt: new Date(Date.now() + 3600_000).toISOString(),
        endsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        reason: 'Overlapping test',
        permissions: { assign: true, approve: false, schedule: false, reports: false },
      });
    expect(overlapRes.status).toBe(400);
  });

  it('enforces ADMIN vs TP separation of duties, tokenVersion revocation on password change, and generic anti-enumeration errors', async () => {
    const tp = await loginAs('thanhnv.sct');

    // Create a temporary ADMIN user to test separation of duties cleanly
    const adminUname = `audit_adm_${Date.now().toString().slice(-5)}`;
    const createdAdmin = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        username: adminUname,
        password: 'AuditAdmin@2026',
        fullName: 'Quản trị CNTT Kiểm thử',
        email: `${adminUname}@sct.thanhhoa.gov.vn`,
        systemRole: 'ADMIN',
        officialTitle: 'Chuyên viên',
      })
      .expect(201);
    createdUserIds.push(createdAdmin.body.id);

    const admin = await loginAs(adminUname, 'AuditAdmin@2026');

    // ADMIN cannot promote self to TP or edit TP account
    const selfPromote = await request(app.getHttpServer())
      .patch(`/api/users/${admin.user.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ systemRole: 'TP' });
    expect(selfPromote.status).toBe(403);

    const editTp = await request(app.getHttpServer())
      .patch(`/api/users/${tp.user.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ isActive: false });
    expect(editTp.status).toBe(403);

    // Anti-enumeration: non-existent user and wrong password return identical error message
    const badUserRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'nonexistent_user_xyz', password: 'WrongPassword@1' })
      .expect(401);
    const uname = `audit_rev_${Date.now().toString().slice(-5)}`;
    const createdUser = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        username: uname,
        password: 'AuditUser@2026',
        fullName: 'Cán bộ Kiểm thử Thu hồi Token',
        email: `${uname}@sct.thanhhoa.gov.vn`,
        systemRole: 'CV',
        officialTitle: 'Chuyên viên',
      })
      .expect(201);
    createdUserIds.push(createdUser.body.id);

    const badPassRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: uname, password: 'WrongPassword@1' })
      .expect(401);
    expect(badPassRes.body.message).toBe(badUserRes.body.message);

    // Token revocation on password change: old token immediately 401, returned new token works!
    const session = await loginAs(uname, 'AuditUser@2026');
    const chgRes = await request(app.getHttpServer())
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${session.token}`)
      .send({ currentPassword: 'AuditUser@2026', newPassword: 'AuditUserNew@2026' })
      .expect(201);
    expect(chgRes.body.accessToken).toBeTruthy();

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${session.token}`)
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${chgRes.body.accessToken}`)
      .expect(200);
  });

  it('handles 15-row eOffice commit without AuditLog VarChar(100) overflow, serves paginated lean mines + detail history, and excludes ADMIN from schedules & dashboard', async () => {
    const tp = await loginAs('thanhnv.sct');
    const cvAnh = await loginAs('anhdx.sct');

    // Batch commit 15 tasks -> resourceId must not overflow AuditLog VarChar(100)
    const batchItems = Array.from({ length: 15 }, (_, idx) => ({
      title: `Audit batch eOffice task #${idx + 1}`,
      docInNo: `AUDIT-${Date.now()}-${idx + 1}/SCT`,
      type: 'CHI_DAO',
      priority: 'NORMAL',
      ownerId: cvAnh.user.id,
      dueDate: '2026-12-30',
    }));

    const commitRes = await request(app.getHttpServer())
      .post('/api/eoffice/commit')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({ items: batchItems })
      .expect(201);
    expect(commitRes.body.importedCount).toBe(15);
    for (const t of commitRes.body.tasks) createdTaskIds.push(t.id);

    // Mines paginated list omits facets when includeFacets=false & returns exact page size
    const minesPage = await request(app.getHttpServer())
      .get('/api/mines?page=1&pageSize=10&includeFacets=false')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(minesPage.body.items.length).toBeLessThanOrEqual(10);
    expect(minesPage.body.pagination.pageSize).toBe(10);
    expect(minesPage.body.facets).toBeUndefined();

    // Consecutive Undo steps back properly (doesn't repeat same snapshot)
    const mineCreate = await request(app.getHttpServer())
      .post('/api/mines')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        name: 'Mỏ kiểm thử Undo 2 lần',
        mineralType: 'Đất san lấp',
        commune: 'Xã Cẩm Vân',
        notes: 'v1',
      })
      .expect(201);
    createdMineIds.push(mineCreate.body.id);

    await request(app.getHttpServer())
      .patch(`/api/mines/${mineCreate.body.id}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .send({ notes: 'v2' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/mines/${mineCreate.body.id}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .send({ notes: 'v3' })
      .expect(200);

    const undo1 = await request(app.getHttpServer())
      .post(`/api/mines/${mineCreate.body.id}/undo`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(201);
    expect(undo1.body.notes).toBe('v2');

    const undo2 = await request(app.getHttpServer())
      .post(`/api/mines/${mineCreate.body.id}/undo`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(201);
    expect(undo2.body.notes).toBe('v1');

    // On-demand GET /mines/:id returns full history
    const detailMine = await request(app.getHttpServer())
      .get(`/api/mines/${mineCreate.body.id}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(detailMine.body.history.length).toBeGreaterThanOrEqual(4);

    // Schedules & Dashboard exclude ADMIN from room staff
    const schedRes = await request(app.getHttpServer())
      .get('/api/schedules')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(schedRes.body.staff.some((s: any) => s.systemRole === 'ADMIN')).toBe(false);

    const dashRes = await request(app.getHttpServer())
      .get('/api/views/dashboard')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(dashRes.body.staffWorkload.every((s: any) => s.fullName !== 'Quản trị hệ thống')).toBe(true);

    // Invalid UUID returns clean 400 (not 500)
    const badUuidRes = await request(app.getHttpServer())
      .get('/api/tasks/not-a-valid-uuid')
      .set('Authorization', `Bearer ${tp.token}`);
    expect(badUuidRes.status).toBe(400);
  });
});
