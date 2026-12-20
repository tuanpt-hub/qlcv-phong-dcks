import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../dist/src/app.module';

describe('Sprint 3 Integration & RBAC Suite (M07 TTHC/Pause Clock & M08 Working Groups)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const createdTaskIds: string[] = [];
  const createdTeamIds: string[] = [];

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
    if (createdTeamIds.length > 0) {
      await prisma.team.deleteMany({ where: { id: { in: createdTeamIds } } });
    }
    await prisma.$disconnect();
    await app.close();
  });

  it('TC-CLOCK-01 (M07): TTHC Pause Clock across weekend & Jan 1 holiday shifts dueDate by exact 7 working days + enforces co-owner 403', async () => {
    const tp = await loginAs('thanhnv.sct');
    const cvAnh = await loginAs('anhdx.sct');
    const cvLien = await loginAs('lientt.sct');

    const proc = await prisma.procedure.findFirstOrThrow();
    const team3 = await prisma.team.findFirstOrThrow({
      where: { name: { contains: 'Tổ 3' } },
    });

    const createRes = await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        title: 'TC-CLOCK-01 Hồ sơ TTHC thăm dò khoáng sản thử nghiệm tạm dừng đồng hồ',
        type: 'TTHC',
        procedureId: proc.id,
        ownerId: cvAnh.user.id,
        coOwnerIds: [cvLien.user.id],
        teamId: team3.id,
        dueDate: '2027-01-08T17:00:00+07:00',
      })
      .expect(201);
    const taskId = createRes.body.id;
    createdTaskIds.push(taskId);

    // Co-owner cannot move step or pause
    const coOwnerMove = await request(app.getHttpServer())
      .post(`/api/tthc/tasks/${taskId}/move-step`)
      .set('Authorization', `Bearer ${cvLien.token}`)
      .send({ stepIndex: 1 });
    expect(coOwnerMove.status).toBe(403);

    // Owner moves to step 1
    const moveRes = await request(app.getHttpServer())
      .post(`/api/tthc/tasks/${taskId}/move-step`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({ stepIndex: 1, note: 'Đã kiểm tra đủ thành phần hồ sơ' })
      .expect(201);
    expect(moveRes.body.currentStepIndex).toBe(1);

    // Pause on Mon 2026-12-28 (requires docNo + reason)
    const pauseRes = await request(app.getHttpServer())
      .post(`/api/tthc/tasks/${taskId}/pause`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({
        docNo: '1588/SCT-ĐCKS',
        reason: 'Chờ doanh nghiệp bổ sung bản đồ địa hình VN-2000',
        startedAt: '2026-12-28T09:00:00+07:00',
      })
      .expect(201);
    expect(pauseRes.body.status).toBe('PAUSED');

    // Moving step while paused is blocked
    const moveWhilePaused = await request(app.getHttpServer())
      .post(`/api/tthc/tasks/${taskId}/move-step`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({ stepIndex: 2 });
    expect(moveWhilePaused.status).toBe(400);

    // Resume on Thu 2027-01-07 -> spans 2027-01-01 holiday + Sat/Sun -> exact 7 working days -> dueDate 2027-01-08 shifts to 2027-01-19
    const resumeRes = await request(app.getHttpServer())
      .post(`/api/tthc/tasks/${taskId}/resume`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({
        resumedAt: '2027-01-07T09:00:00+07:00',
        note: 'Doanh nghiệp đã nộp đủ hồ sơ bổ sung',
      })
      .expect(201);

    expect(resumeRes.body.status).toBe('IN_PROGRESS');
    expect(resumeRes.body.pausedDaysApplied).toBe(7);
    expect(resumeRes.body.previousDueDate).toBe('2027-01-08');
    expect(resumeRes.body.newDueDate).toBe('2027-01-19');

    // TTHC Board returns computed step deadlines
    const boardRes = await request(app.getHttpServer())
      .get('/api/tthc/board')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    const found = boardRes.body.items.find((i: any) => i.id === taskId);
    expect(found).toBeTruthy();
    expect(found.computedSteps.length).toBeGreaterThan(0);
  });

  it('M08 Working Groups: TP creates team, TT edits own team, TT blocked from changing leader or editing other team, CV blocked from non-member team', async () => {
    const tp = await loginAs('thanhnv.sct');
    const ppChung = await loginAs('chungnd.sct');
    const ttHung = await loginAs('hungvd.sct');
    const cvAnh = await loginAs('anhdx.sct');

    // PP (non-delegated) cannot create team
    const ppCreate = await request(app.getHttpServer())
      .post('/api/teams')
      .set('Authorization', `Bearer ${ppChung.token}`)
      .send({
        name: 'Tổ thử nghiệm PP không ủy quyền',
        type: 'PROJECT',
        leaderId: ppChung.user.id,
      });
    expect(ppCreate.status).toBe(403);

    // TP creates a project team led by CV Vũ Đình Hùng
    const createTeam = await request(app.getHttpServer())
      .post('/api/teams')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        name: 'Tổ 7 – Thử nghiệm kiểm kê mỏ 2026',
        type: 'PROJECT',
        description: 'Tổ chuyên đề kiểm kê mỏ vật liệu xây dựng',
        leaderId: ttHung.user.id,
        memberIds: [ttHung.user.id],
        milestones: [
          { id: 'm1', title: 'Tổng hợp danh mục mỏ', dueDate: '2026-12-30', done: false },
        ],
      })
      .expect(201);
    const newTeamId = createTeam.body.id;
    createdTeamIds.push(newTeamId);

    // Reload TT token so ledTeamIds includes newTeamId
    const ttHungFresh = await loginAs('hungvd.sct');

    // TT edits own team description & progress -> 200 OK
    const ttEditOwn = await request(app.getHttpServer())
      .patch(`/api/teams/${newTeamId}`)
      .set('Authorization', `Bearer ${ttHungFresh.token}`)
      .send({
        description: 'Đã cập nhật tiến độ khảo sát đợt 1',
        progressPct: 35,
      })
      .expect(200);
    expect(ttEditOwn.body.progressPct).toBe(35);

    // TT attempts to change team leader -> 403 Forbidden (only TP!)
    const ttChangeLeader = await request(app.getHttpServer())
      .patch(`/api/teams/${newTeamId}`)
      .set('Authorization', `Bearer ${ttHungFresh.token}`)
      .send({ leaderId: cvAnh.user.id });
    expect(ttChangeLeader.status).toBe(403);

    // TT attempts to edit Tổ 3 (another team) -> 403 Forbidden
    const team3 = await prisma.team.findFirstOrThrow({
      where: { name: { contains: 'Tổ 3' } },
    });
    const ttEditOther = await request(app.getHttpServer())
      .patch(`/api/teams/${team3.id}`)
      .set('Authorization', `Bearer ${ttHungFresh.token}`)
      .send({ progressPct: 99 });
    expect(ttEditOther.status).toBe(403);

    // CV (not a member of newTeamId) cannot view detail -> 403 Forbidden
    const cvNonMember = await request(app.getHttpServer())
      .get(`/api/teams/${newTeamId}`)
      .set('Authorization', `Bearer ${cvAnh.token}`);
    expect(cvNonMember.status).toBe(403);

    // TT views full 8-mode detail payload -> 200 OK
    const detailRes = await request(app.getHttpServer())
      .get(`/api/teams/${newTeamId}`)
      .set('Authorization', `Bearer ${ttHungFresh.token}`)
      .expect(200);
    expect(detailRes.body.permissions.canEditTeam).toBe(true);
    expect(detailRes.body.permissions.canChangeLeader).toBe(false);
    expect(detailRes.body.permissions.canAssignInTeam).toBe(true);
  });
});
