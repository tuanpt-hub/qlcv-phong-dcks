import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../dist/src/app.module';

describe('Sprint 1 Integration & RBAC Acceptance Suite (PRD v2.0 Section 8.3)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const createdTaskIds: string[] = [];
  const createdDelegationIds: string[] = [];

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
    if (createdDelegationIds.length > 0) {
      await prisma.delegation.deleteMany({
        where: { id: { in: createdDelegationIds } },
      });
    }
    await prisma.$disconnect();
    await app.close();
  });

  it('TC-RBAC-01: PP without delegation gets 403 on assign_any and approve_tp', async () => {
    const pp = await loginAs('chungnd.sct');
    const cv = await prisma.user.findUniqueOrThrow({ where: { username: 'anhdx.sct' } });
    const waitTpTask = await prisma.task.findFirstOrThrow({ where: { status: 'WAIT_TP' } });

    const assignRes = await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${pp.token}`)
      .send({
        title: 'Test PP vượt quyền giao việc toàn phòng',
        ownerId: cv.id,
      });
    expect(assignRes.status).toBe(403);

    const approveRes = await request(app.getHttpServer())
      .post(`/api/tasks/${waitTpTask.id}/approve-tp`)
      .set('Authorization', `Bearer ${pp.token}`)
      .send({ qualityRating: 5 });
    expect(approveRes.status).toBe(403);

    // Verify DENIED audit log recorded
    const deniedLog = await prisma.auditLog.findFirst({
      where: { actorId: pp.user.id, action: 'approve_tp', outcome: 'DENIED' },
      orderBy: { createdAt: 'desc' },
    });
    expect(deniedLog).toBeTruthy();
  });

  it('TC-RBAC-02: PP_DEL is hard-blocked from admin_system and cancel_task even with active delegation', async () => {
    const tp = await prisma.user.findUniqueOrThrow({ where: { username: 'thanhnv.sct' } });
    const pp = await prisma.user.findUniqueOrThrow({ where: { username: 'tinhnv.sct' } });

    const del = await prisma.delegation.create({
      data: {
        delegatorId: tp.id,
        delegateeId: pp.id,
        startsAt: new Date(Date.now() - 3600_000),
        endsAt: new Date(Date.now() + 86_400_000),
        reason: 'Test ủy quyền Điều 5.7',
        permissions: { assign: true, approve: true, schedule: false, reports: true },
        status: 'ACTIVE',
      },
    });
    createdDelegationIds.push(del.id);

    const ppDel = await loginAs('tinhnv.sct');
    expect(ppDel.user.effectiveRole).toBe('PP_DEL');

    // Hard-blocked from Admin / Audit
    const auditRes = await request(app.getHttpServer())
      .get('/api/audit')
      .set('Authorization', `Bearer ${ppDel.token}`);
    expect(auditRes.status).toBe(403);

    // Hard-blocked from cancel_task
    const activeTask = await prisma.task.findFirstOrThrow({ where: { status: 'IN_PROGRESS' } });
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/tasks/${activeTask.id}/cancel`)
      .set('Authorization', `Bearer ${ppDel.token}`)
      .send({ cancelReason: 'Thử hủy khi được ủy quyền' });
    expect(cancelRes.status).toBe(403);
  });

  it('TC-RBAC-03: TT Tổ 6 cannot assign to outsider or approve task of Tổ 3', async () => {
    const tt = await loginAs('hungvd.sct');
    const team6 = await prisma.team.findFirstOrThrow({
      where: { name: { contains: 'Tổ 6' } },
    });
    const outsider = await prisma.user.findUniqueOrThrow({ where: { username: 'anhdx.sct' } });
    const waitTtTeam4 = await prisma.task.findFirstOrThrow({ where: { status: 'WAIT_TT' } });

    const assignOutside = await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tt.token}`)
      .send({
        title: 'Test TT giao ngoài tổ',
        teamId: team6.id,
        ownerId: outsider.id,
      });
    expect(assignOutside.status).toBe(403);

    const approveOtherTeam = await request(app.getHttpServer())
      .post(`/api/tasks/${waitTtTeam4.id}/approve-tt`)
      .set('Authorization', `Bearer ${tt.token}`)
      .send({ ttNote: 'Thử duyệt chéo tổ' });
    expect(approveOtherTeam.status).toBe(403);
  });

  it('TC-RBAC-04: CV only sees own/co-owned tasks and member teams; co-owner cannot report complete', async () => {
    const cv = await loginAs('anhdx.sct');

    const tasksRes = await request(app.getHttpServer())
      .get('/api/views/tasks')
      .set('Authorization', `Bearer ${cv.token}`)
      .expect(200);
    for (const t of tasksRes.body.items) {
      expect(t.ownerId === cv.user.id || t.coOwnerIds.includes(cv.user.id)).toBe(true);
    }

    const teamsRes = await request(app.getHttpServer())
      .get('/api/teams')
      .set('Authorization', `Bearer ${cv.token}`)
      .expect(200);
    for (const team of teamsRes.body) {
      expect(team.memberIds.includes(cv.user.id) || team.leaderId === cv.user.id).toBe(true);
    }

    // Find a task where dxanh is co-owner (not owner)
    const coOwned = tasksRes.body.items.find(
      (t: any) => t.ownerId !== cv.user.id && t.coOwnerIds.includes(cv.user.id) && t.status === 'IN_PROGRESS',
    );
    expect(coOwned).toBeTruthy();

    const reportRes = await request(app.getHttpServer())
      .post(`/api/tasks/${coOwned.id}/report-complete`)
      .set('Authorization', `Bearer ${cv.token}`)
      .send({
        resultDocs: [
          {
            docNo: '999/BC-TEST',
            docDate: '2026-12-20',
            summary: 'Thử báo cáo thay người chủ trì',
            eofficeStatus: 'SUBMITTED_LDS',
          },
        ],
      });
    expect(reportRes.status).toBe(403);
  });

  it('TC-RBAC-05: LDS is strictly read-only except LDS_DIRECTIVE comments', async () => {
    const lds = await loginAs('lanhdaoso.sct');
    const anyTask = await prisma.task.findFirstOrThrow({ where: { status: 'IN_PROGRESS' } });

    const createRes = await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${lds.token}`)
      .send({ title: 'LDS tạo việc', ownerId: lds.user.id });
    expect(createRes.status).toBe(403);

    const directiveRes = await request(app.getHttpServer())
      .post(`/api/tasks/${anyTask.id}/logs`)
      .set('Authorization', `Bearer ${lds.token}`)
      .send({
        logType: 'LDS_DIRECTIVE',
        content: 'Đề nghị Phòng ĐCKS báo cáo tiến độ trước ngày 25/12.',
      });
    expect(directiveRes.status).toBe(201);
  });

  it('TC-FLOW-01 & TC-FLOW-02: 2-level routing (Team 1 skips WAIT_TT; Team 3 goes WAIT_TT -> Return -> WAIT_TT -> WAIT_TP -> COMPLETED locked)', async () => {
    const tp = await loginAs('thanhnv.sct');
    const ppChung = await loginAs('chungnd.sct');
    const cvThanh = await loginAs('thanhdv.sct');
    const cvAnh = await loginAs('anhdx.sct');

    const team1 = await prisma.team.findFirstOrThrow({ where: { name: { contains: 'Tổ 1' } } });
    const team3 = await prisma.team.findFirstOrThrow({ where: { name: { contains: 'Tổ 3' } } });

    // TC-FLOW-01: Team 1 (led by TP) skips WAIT_TT
    const t1Res = await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        title: 'TC-FLOW-01 Task Tổ 1 (TP là Tổ trưởng)',
        ownerId: cvThanh.user.id,
        teamId: team1.id,
        checklist: [{ id: '1', text: 'Hoàn thiện dự thảo', done: true }],
      })
      .expect(201);
    createdTaskIds.push(t1Res.body.id);

    const t1Report = await request(app.getHttpServer())
      .post(`/api/tasks/${t1Res.body.id}/report-complete`)
      .set('Authorization', `Bearer ${cvThanh.token}`)
      .send({
        resultDocs: [
          {
            docNo: '101/BC-KH403',
            docDate: '2026-12-20',
            summary: 'Báo cáo kết quả Tổ 1',
            eofficeStatus: 'SUBMITTED_LDS',
          },
        ],
      })
      .expect(201);
    expect(t1Report.body.status).toBe('WAIT_TP');

    // TC-FLOW-02: Team 3 (led by PP Nguyễn Đức Chung) -> WAIT_TT -> Return (dueDate unchanged) -> Re-report -> TT approve -> TP approve 5★ -> Locked
    const t3Res = await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        title: 'TC-FLOW-02 Task Tổ 3 (PP làm Tổ trưởng)',
        ownerId: cvAnh.user.id,
        teamId: team3.id,
        dueDate: '2026-12-28T17:00:00.000Z',
        checklist: [{ id: '1', text: 'Kiểm tra trữ lượng', done: true }],
      })
      .expect(201);
    createdTaskIds.push(t3Res.body.id);

    const rep1 = await request(app.getHttpServer())
      .post(`/api/tasks/${t3Res.body.id}/report-complete`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({
        resultDocs: [
          {
            docNo: '202/TTr-TD',
            docDate: '2026-12-20',
            summary: 'Tờ trình phê duyệt trữ lượng',
            eofficeStatus: 'SUBMITTED_LDS',
          },
        ],
      })
      .expect(201);
    expect(rep1.body.status).toBe('WAIT_TT');

    const ret1 = await request(app.getHttpServer())
      .post(`/api/tasks/${t3Res.body.id}/return-tt`)
      .set('Authorization', `Bearer ${ppChung.token}`)
      .send({ reason: 'Bổ sung tọa độ VN-2000 góc ranh giới số 4' })
      .expect(201);
    expect(ret1.body.status).toBe('IN_PROGRESS');
    expect(ret1.body.returnedCount).toBe(1);
    expect(ret1.body.dueDate).toBe(t3Res.body.dueDate);

    await request(app.getHttpServer())
      .post(`/api/tasks/${t3Res.body.id}/report-complete`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({
        resultDocs: [
          {
            docNo: '202B/TTr-TD',
            docDate: '2026-12-20',
            summary: 'Tờ trình phê duyệt trữ lượng (đã bổ sung tọa độ)',
            eofficeStatus: 'SUBMITTED_LDS',
          },
        ],
      })
      .expect(201);

    const ttOk = await request(app.getHttpServer())
      .post(`/api/tasks/${t3Res.body.id}/approve-tt`)
      .set('Authorization', `Bearer ${ppChung.token}`)
      .send({ ttNote: 'Đã rà soát đạt yêu cầu kỹ thuật' })
      .expect(201);
    expect(ttOk.body.status).toBe('WAIT_TP');

    const tpOk = await request(app.getHttpServer())
      .post(`/api/tasks/${t3Res.body.id}/approve-tp`)
      .set('Authorization', `Bearer ${tp.token}`)
      .send({ qualityRating: 5, tpNote: 'Xuất sắc, đúng hạn' })
      .expect(201);
    expect(tpOk.body.status).toBe('COMPLETED');
    expect(tpOk.body.qualityRating).toBe(5);

    // Locked against further edits
    const editLocked = await request(app.getHttpServer())
      .patch(`/api/tasks/${t3Res.body.id}`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({ progressPct: 80 });
    expect(editLocked.status).toBe(400);
  });

  it('TC-QU-01 & Excel Export: Quick Update flips task to GREEN immediately and Excel has 2 sheets', async () => {
    const cv = await loginAs('hungvd.sct');
    const quRes = await request(app.getHttpServer())
      .get('/api/views/quick-update')
      .set('Authorization', `Bearer ${cv.token}`)
      .expect(200);

    const target = quRes.body.items[0];
    expect(target).toBeTruthy();

    const saveRes = await request(app.getHttpServer())
      .post('/api/views/quick-update')
      .set('Authorization', `Bearer ${cv.token}`)
      .send({
        taskId: target.id,
        progressPct: 70,
        hasBlocker: false,
        note: 'Đã đôn đốc xong báo cáo sản lượng',
      })
      .expect(201);
    expect(saveRes.body.quickUpdateColor).toBe('GREEN');
    expect(saveRes.body.progressPct).toBe(70);

    // Verify Excel export
    const tp = await loginAs('thanhnv.sct');
    const xlsxRes = await request(app.getHttpServer())
      .get('/api/views/tasks/export.xlsx')
      .set('Authorization', `Bearer ${tp.token}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxRes.body as Buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Danh sách nhiệm vụ',
      'Tổng hợp tình trạng',
    ]);
    expect(wb.getWorksheet('Danh sách nhiệm vụ')!.rowCount).toBeGreaterThan(3);
  });
});
