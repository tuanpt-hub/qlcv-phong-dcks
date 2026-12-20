import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../dist/src/app.module';

describe('Sprint 2 Integration & RBAC Suite (M04 eOffice, M05 Schedules, M06 Delegations)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const createdTaskIds: string[] = [];
  const createdMappingIds: string[] = [];
  const createdDelegationIds: string[] = [];
  const testWeekStart = '2026-12-28';

  async function loginAs(username: string): Promise<{ token: string; user: any }> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username, password: 'Dcks@2026' })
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
    if (createdMappingIds.length > 0) {
      await prisma.eofficeColumnMapping.deleteMany({
        where: { id: { in: createdMappingIds } },
      });
    }
    if (createdDelegationIds.length > 0) {
      await prisma.delegation.deleteMany({
        where: { id: { in: createdDelegationIds } },
      });
    }
    await prisma.schedule.deleteMany({
      where: { weekStartDate: new Date(`${testWeekStart}T00:00:00.000Z`) },
    });
    await prisma.scheduleWeek.deleteMany({
      where: { weekStartDate: new Date(`${testWeekStart}T00:00:00.000Z`) },
    });
    await prisma.$disconnect();
    await app.close();
  });

  it('M04 eOffice: enforces RBAC, parses sample Excel, detects duplicates, auto-fills +7d dueDate, suggests owner by area, and batch commits', async () => {
    const tp = await loginAs('thanhnv.sct');
    const pp = await loginAs('chungnd.sct');

    // PP without delegation cannot preview/import eOffice
    const ppBlocked = await request(app.getHttpServer())
      .post('/api/eoffice/preview')
      .set('Authorization', `Bearer ${pp.token}`)
      .send({ rows: [{ a: '1' }], mapping: { titleCol: 'a' } });
    expect(ppBlocked.status).toBe(403);

    // Step 1: Download sample xlsx & upload to /parse
    const sampleRes = await request(app.getHttpServer())
      .get('/api/eoffice/sample.xlsx')
      .set('Authorization', `Bearer ${tp.token}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    const parseRes = await request(app.getHttpServer())
      .post('/api/eoffice/parse')
      .set('Authorization', `Bearer ${tp.token}`)
      .attach('file', sampleRes.body as Buffer, 'Mau_eOffice.xlsx')
      .expect(201);

    expect(parseRes.body.totalRows).toBe(4);
    expect(parseRes.body.suggestedMapping.titleCol).toBe('Trích yếu nội dung');

    // Step 2: Save reusable mapping template
    const mapRes = await request(app.getHttpServer())
      .post('/api/eoffice/mappings')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        name: 'Mẫu chuẩn eOffice Sở Công Thương (Test)',
        mapping: parseRes.body.suggestedMapping,
        isDefault: true,
      })
      .expect(201);
    createdMappingIds.push(mapRes.body.id);

    // Step 3: Preview (duplicate detection + +7d dueDate + smart suggestion)
    const previewRes = await request(app.getHttpServer())
      .post('/api/eoffice/preview')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        rows: parseRes.body.rows,
        mapping: parseRes.body.suggestedMapping,
      })
      .expect(201);

    expect(previewRes.body.summary.duplicates).toBe(1);
    expect(previewRes.body.summary.autoFilledDueDates).toBe(1);
    const items = previewRes.body.items as any[];
    expect(items[0].isDuplicate).toBe(true);
    expect(items[1].dueDateAutoFilled).toBe(true);
    expect(items[1].priority).toBe('URGENT');

    // Step 4: Batch commit 1 selected non-duplicate row
    const commitTarget = items[1];
    const commitRes = await request(app.getHttpServer())
      .post('/api/eoffice/commit')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        items: [
          {
            title: commitTarget.title,
            docInNo: commitTarget.docInNo,
            orgName: commitTarget.orgName,
            type: commitTarget.type,
            priority: commitTarget.priority,
            ownerId: commitTarget.suggestedOwnerId,
            teamId: commitTarget.suggestedTeamId,
            dueDate: commitTarget.dueDate,
          },
        ],
      })
      .expect(201);

    expect(commitRes.body.importedCount).toBe(1);
    expect(commitRes.body.tasks[0].source).toBe('EOFFICE');
    expect(commitRes.body.tasks[0].code).toMatch(/^NV-\d{4}$/);
    createdTaskIds.push(commitRes.body.tasks[0].id);
  });

  it('M05 Weekly Schedule: 7-day slots, TP approval, post-approval MỚI flag, and LDS read-only block', async () => {
    const tp = await loginAs('thanhnv.sct');
    const cv = await loginAs('anhdx.sct');
    const lds = await loginAs('lanhdaoso.sct');

    // LDS cannot register schedule
    const ldsBlocked = await request(app.getHttpServer())
      .put('/api/schedules/slot')
      .set('Authorization', `Bearer ${lds.token}`)
      .send({
        weekStartDate: testWeekStart,
        dayOfWeek: 0,
        slot: 'AM',
        type: 'HOP',
        content: 'Thử sửa lịch từ LĐS',
      });
    expect(ldsBlocked.status).toBe(403);

    // CV cannot approve week
    const cvApproveBlocked = await request(app.getHttpServer())
      .post('/api/schedules/approve')
      .set('Authorization', `Bearer ${cv.token}`)
      .send({ weekStartDate: testWeekStart });
    expect(cvApproveBlocked.status).toBe(403);

    // CV registers Monday AM & Sunday PM (full 7 days supported)
    const slot1 = await request(app.getHttpServer())
      .put('/api/schedules/slot')
      .set('Authorization', `Bearer ${cv.token}`)
      .send({
        weekStartDate: testWeekStart,
        dayOfWeek: 0,
        slot: 'AM',
        type: 'HOP',
        content: 'Giao ban Phòng sáng Thứ Hai (Điều 13.2)',
      })
      .expect(200);
    expect(slot1.body.isModifiedAfterApproval).toBe(false);

    // TP approves week
    const approved = await request(app.getHttpServer())
      .post('/api/schedules/approve')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({ weekStartDate: testWeekStart })
      .expect(201);
    expect(approved.body.isApproved).toBe(true);

    // CV modifies slot AFTER approval -> must set isModifiedAfterApproval = true (MỚI)
    const slotAfter = await request(app.getHttpServer())
      .put('/api/schedules/slot')
      .set('Authorization', `Bearer ${cv.token}`)
      .send({
        weekStartDate: testWeekStart,
        dayOfWeek: 2,
        slot: 'PM',
        type: 'KIEM_TRA_THUC_DIA',
        content: 'Kiểm tra đột xuất mỏ đá Cẩm Thủy',
      })
      .expect(200);
    expect(slotAfter.body.isModifiedAfterApproval).toBe(true);

    // CV adds 2 events on Thursday out of order (10:30 first, then 07:45) -> must sort 07:45 above 10:30
    const lateSlot = await request(app.getHttpServer())
      .put('/api/schedules/slot')
      .set('Authorization', `Bearer ${cv.token}`)
      .send({
        createNew: true,
        weekStartDate: testWeekStart,
        dayOfWeek: 3,
        slot: 'AM',
        startTime: '10:30',
        type: 'HOP',
        content: 'Họp rà soát hồ sơ lúc 10h30',
      })
      .expect(200);
    expect(lateSlot.body.startTime).toBe('10:30');

    const earlySlot = await request(app.getHttpServer())
      .put('/api/schedules/slot')
      .set('Authorization', `Bearer ${cv.token}`)
      .send({
        createNew: true,
        weekStartDate: testWeekStart,
        dayOfWeek: 3,
        slot: 'AM',
        startTime: '07:45',
        type: 'KIEM_TRA_THUC_DIA',
        content: 'Xuất phát kiểm tra thực địa lúc 07h45',
      })
      .expect(200);
    expect(earlySlot.body.startTime).toBe('07:45');

    const weekGet = await request(app.getHttpServer())
      .get(`/api/schedules?weekStart=${testWeekStart}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(weekGet.body.days.length).toBe(7);
    expect(weekGet.body.weekMeta.isApproved).toBe(true);
    expect(weekGet.body.todayDateKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const thuSlots = (weekGet.body.slots as any[]).filter(
      (s) => s.dayOfWeek === 3 && s.userId === cv.user.id,
    );
    expect(thuSlots.map((s) => s.startTime)).toEqual(['07:45', '10:30']);

    // Delete works for owner and blocks LDS
    const ldsDelBlocked = await request(app.getHttpServer())
      .delete(`/api/schedules/slot/${lateSlot.body.id}`)
      .set('Authorization', `Bearer ${lds.token}`);
    expect(ldsDelBlocked.status).toBe(403);

    await request(app.getHttpServer())
      .delete(`/api/schedules/slot/${lateSlot.body.id}`)
      .set('Authorization', `Bearer ${cv.token}`)
      .expect(200);
  });

  it('M06 Delegation (Điều 5.7): blocks CV delegatee, enforces granular delegated perms, blocks sub-delegation, and revokes immediately', async () => {
    const tp = await loginAs('thanhnv.sct');
    const ppChanh = await loginAs('chanhlq.sct');
    const cv = await prisma.user.findUniqueOrThrow({ where: { username: 'anhdx.sct' } });

    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 86_400_000).toISOString();

    // Hard-block delegating to CV (Điều 5.7)
    const cvDelRes = await request(app.getHttpServer())
      .post('/api/delegations')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        delegateeId: cv.id,
        startsAt,
        endsAt,
        reason: 'Thử ủy quyền cho chuyên viên',
        permissions: { assign: true, approve: false, schedule: false, reports: false },
      });
    expect(cvDelRes.status).toBe(400);

    // TP delegates schedule=true, assign=false to Phó TP Lê Quang Chánh
    const delRes = await request(app.getHttpServer())
      .post('/api/delegations')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        delegateeId: ppChanh.user.id,
        startsAt,
        endsAt,
        reason: 'Trưởng phòng đi công tác Bộ Công Thương 01 ngày',
        permissions: { assign: false, approve: false, schedule: true, reports: true },
      })
      .expect(201);
    createdDelegationIds.push(delRes.body.id);

    // PP_DEL can approve weekly schedule (schedule: true) with onBehalfOfTp = true
    const approveSched = await request(app.getHttpServer())
      .post('/api/schedules/approve')
      .set('Authorization', `Bearer ${ppChanh.token}`)
      .send({ weekStartDate: testWeekStart })
      .expect(201);
    expect(approveSched.body.onBehalfOfTp).toBe(true);

    // PP_DEL CANNOT import eOffice (assign: false)
    const eofficeDenied = await request(app.getHttpServer())
      .post('/api/eoffice/preview')
      .set('Authorization', `Bearer ${ppChanh.token}`)
      .send({ rows: [{ a: 'test' }], mapping: { titleCol: 'a' } });
    expect(eofficeDenied.status).toBe(403);

    // PP_DEL CANNOT sub-delegate (anti privilege escalation Điều 5.7)
    const ppChung = await prisma.user.findUniqueOrThrow({ where: { username: 'chungnd.sct' } });
    const subDelDenied = await request(app.getHttpServer())
      .post('/api/delegations')
      .set('Authorization', `Bearer ${ppChanh.token}`)
      .send({
        delegateeId: ppChung.id,
        startsAt,
        endsAt,
        reason: 'Thử ủy quyền tiếp',
        permissions: { assign: false, approve: false, schedule: true, reports: false },
      });
    expect(subDelDenied.status).toBe(403);

    // TP revokes delegation -> immediate effect on next request
    await request(app.getHttpServer())
      .post(`/api/delegations/${delRes.body.id}/revoke`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(201);

    const afterRevoke = await request(app.getHttpServer())
      .post('/api/schedules/approve')
      .set('Authorization', `Bearer ${ppChanh.token}`)
      .send({ weekStartDate: testWeekStart });
    expect(afterRevoke.status).toBe(403);
  });
});
