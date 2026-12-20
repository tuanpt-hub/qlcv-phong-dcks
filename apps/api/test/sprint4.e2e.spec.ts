import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { PrismaClient } from '@prisma/client';
import { REPORT_OFFICIAL_TITLES } from '@qlcv/shared';
import { AppModule } from '../dist/src/app.module';

describe('Sprint 4 Integration & RBAC Suite (M09 Mines DB & Reports, M10 Notifications & Scheduler)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const createdMineIds: string[] = [];
  const createdTaskIds: string[] = [];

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
    if (createdMineIds.length > 0) {
      await prisma.mine.deleteMany({ where: { id: { in: createdMineIds } } });
    }
    await prisma.$disconnect();
    await app.close();
  });

  it('M09 Mines DB: CV edits with old->new diff, LDS blocked 403, non-TP blocked from undo/delete, TP undoes & creates review task & soft deletes', async () => {
    const tp = await loginAs('thanhnv.sct');
    const cvAnh = await loginAs('anhdx.sct');
    const ppChung = await loginAs('chungnd.sct');
    const lds = await loginAs('lanhdaoso.sct');

    // LDS blocked from creating mine
    const ldsCreate = await request(app.getHttpServer())
      .post('/api/mines')
      .set('Authorization', `Bearer ${lds.token}`)
      .send({
        name: 'Mỏ thử nghiệm LĐS',
        mineralType: 'Đất san lấp',
        commune: 'Cẩm Thủy',
      });
    expect(ldsCreate.status).toBe(403);

    // CV creates mine
    const created = await request(app.getHttpServer())
      .post('/api/mines')
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({
        name: 'Mỏ thử nghiệm Cẩm Sơn',
        mineralType: 'Đá vôi',
        commune: 'Xã Cẩm Sơn, Cẩm Thủy',
        licenseNo: '777/GP-UBND',
        reserveRemaining: '500.000 m3',
        expiryDate: '2027-03-01',
      })
      .expect(201);
    const mineId = created.body.id;
    createdMineIds.push(mineId);
    expect(created.body.isExpiringSoon).toBe(true);

    // CV edits reserveRemaining -> records diff in history
    const updated = await request(app.getHttpServer())
      .patch(`/api/mines/${mineId}`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .send({ reserveRemaining: '420.000 m3' })
      .expect(200);
    expect(updated.body.reserveRemaining).toBe('420.000 m3');
    expect(updated.body.history[0].action).toBe('UPDATE');
    expect(updated.body.history[0].changes[0].oldVal).toBe('500.000 m3');

    // PP (non-TP) cannot undo or delete mine
    const ppUndo = await request(app.getHttpServer())
      .post(`/api/mines/${mineId}/undo`)
      .set('Authorization', `Bearer ${ppChung.token}`);
    expect(ppUndo.status).toBe(403);

    const cvDelete = await request(app.getHttpServer())
      .delete(`/api/mines/${mineId}`)
      .set('Authorization', `Bearer ${cvAnh.token}`);
    expect(cvDelete.status).toBe(403);

    // TP undoes -> restores 500.000 m3
    const undone = await request(app.getHttpServer())
      .post(`/api/mines/${mineId}/undo`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(201);
    expect(undone.body.reserveRemaining).toBe('500.000 m3');

    // TP creates quick review task for expiring mine
    const reviewTask = await request(app.getHttpServer())
      .post(`/api/mines/${mineId}/create-review-task`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(201);
    expect(reviewTask.body.mineId).toBe(mineId);
    expect(reviewTask.body.code).toMatch(/^NV-\d{4}$/);
    createdTaskIds.push(reviewTask.body.id);

    // TP soft-deletes mine -> no longer listed
    await request(app.getHttpServer())
      .delete(`/api/mines/${mineId}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);

    const listAfter = await request(app.getHttpServer())
      .get('/api/mines')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(listAfter.body.items.some((m: any) => m.id === mineId)).toBe(false);
  });

  it('M09 Reports: strictly shows ONLY 3 official titles (no Tổ trưởng), enforces role scoping, and exports real Excel & Word (.docx)', async () => {
    const tp = await loginAs('thanhnv.sct');
    const cvAnh = await loginAs('anhdx.sct');
    const ttHung = await loginAs('hungvd.sct');

    // TP sees all 12 department staff with ONLY the 3 official titles
    const tpRep = await request(app.getHttpServer())
      .get('/api/reports/summary')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(tpRep.body.staffMetrics.length).toBe(12);
    for (const s of tpRep.body.staffMetrics) {
      expect(REPORT_OFFICIAL_TITLES).toContain(s.officialTitle);
      expect(s.officialTitle).not.toBe('Tổ trưởng');
      expect(s.officialTitle).not.toBe('Lãnh đạo Sở');
    }

    // CV (non-leader) sees ONLY self
    const cvRep = await request(app.getHttpServer())
      .get('/api/reports/summary')
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .expect(200);
    expect(cvRep.body.staffMetrics.length).toBe(1);
    expect(cvRep.body.staffMetrics[0].userId).toBe(cvAnh.user.id);

    // TT (Vũ Đình Hùng leading Tổ 6) sees ONLY Tổ 6 members (3 people)
    const ttRep = await request(app.getHttpServer())
      .get('/api/reports/summary')
      .set('Authorization', `Bearer ${ttHung.token}`)
      .expect(200);
    expect(ttRep.body.staffMetrics.length).toBeGreaterThan(1);
    expect(ttRep.body.staffMetrics.length).toBeLessThan(12);

    // Excel export
    const xlsxRes = await request(app.getHttpServer())
      .get('/api/reports/export.xlsx')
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
    expect(wb.getWorksheet('Đánh giá cuối năm')!.rowCount).toBeGreaterThan(10);

    // Word .docx export (OOXML zip signature PK\x03\x04)
    const docxRes = await request(app.getHttpServer())
      .get('/api/reports/export.docx')
      .set('Authorization', `Bearer ${tp.token}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const buf = docxRes.body as Buffer;
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf.subarray(0, 2).toString('utf8')).toBe('PK');
  });

  it('M10 Notifications & Scheduler: blocks CV from triggering sweep, TP triggers sweep queueing app + outbox, mark-all-read clears unreadCount', async () => {
    const tp = await loginAs('thanhnv.sct');
    const cvAnh = await loginAs('anhdx.sct');

    const cvSweep = await request(app.getHttpServer())
      .post('/api/notifications/run-sweep')
      .set('Authorization', `Bearer ${cvAnh.token}`);
    expect(cvSweep.status).toBe(403);

    const sweep = await request(app.getHttpServer())
      .post('/api/notifications/run-sweep')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(201);
    expect(
      sweep.body.totalNotificationsCreated +
        (sweep.body.notificationsDeduplicated ?? 0),
    ).toBeGreaterThan(0);
    expect(sweep.body.expiringMines).toBeGreaterThanOrEqual(2);

    // Second sweep on the same day must deduplicate in-app notifications (0 duplicates)
    const sweep2 = await request(app.getHttpServer())
      .post('/api/notifications/run-sweep')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(201);
    expect(sweep2.body.totalNotificationsCreated).toBe(0);

    const outbox = await request(app.getHttpServer())
      .get('/api/notifications/outbox')
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(outbox.body.length).toBeGreaterThan(0);

    // Mark all read for cvAnh
    await request(app.getHttpServer())
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .expect(201);
    const afterRead = await request(app.getHttpServer())
      .get('/api/notifications')
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .expect(200);
    expect(afterRead.body.unreadCount).toBe(0);
  });

  it('M09 Mines Upgrade: manages MineralType catalog (add/edit/sync/delete) and supports multi-dimensional filtering (group, oldDistrict, grantMethod 66.4)', async () => {
    const tp = await loginAs('thanhnv.sct');
    const cvAnh = await loginAs('anhdx.sct');
    const lds = await loginAs('lanhdaoso.sct');

    // LDS blocked from creating mineral type
    await request(app.getHttpServer())
      .post('/api/mines/mineral-types')
      .set('Authorization', `Bearer ${lds.token}`)
      .send({ name: 'Quặng thử nghiệm LĐS', groupName: 'Khoáng sản khác' })
      .expect(403);

    // TP adds new mineral type
    const createdType = await request(app.getHttpServer())
      .post('/api/mines/mineral-types')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        name: 'Đá thạch anh kiểm thử E2E',
        groupName: 'Khoáng sản khác',
        unit: 'tấn',
        color: 'purple',
      })
      .expect(201);
    const typeId = createdType.body.id;

    // Duplicate name rejected 409
    await request(app.getHttpServer())
      .post('/api/mines/mineral-types')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({ name: 'Đá thạch anh kiểm thử E2E', groupName: 'Khoáng sản khác' })
      .expect(409);

    // Create mine using this type & restructured fields (oldDistrict, areaM2, capacity2027, grantMethod)
    const mineRes = await request(app.getHttpServer())
      .post('/api/mines')
      .set('Authorization', `Bearer ${tp.token}`)
      .send({
        mineGroup: 'Khoáng sản khác',
        name: 'Mỏ thạch anh thử nghiệm',
        mineralType: 'Đá thạch anh kiểm thử E2E',
        companyName: 'Công ty TNHH Thử Nghiệm E2E',
        commune: 'Xã Cẩm Vân',
        oldDistrict: 'Huyện Cẩm Thủy',
        areaM2: 50000,
        reserveTotal: '120.000 tấn',
        capacityYear: '20.000 tấn/năm',
        capacity2027: '25.000 tấn',
        licenseDuration: '10 năm',
        grantMethod: '66.4',
        status: 'CHUA_HOAT_DONG',
        statusDetail: 'Chưa thuê đất',
      })
      .expect(201);
    createdMineIds.push(mineRes.body.id);
    expect(mineRes.body.areaHa).toBe(5);
    expect(mineRes.body.oldDistrict).toBe('Huyện Cẩm Thủy');

    // Rename mineral type -> auto-syncs linked mine
    const renamed = await request(app.getHttpServer())
      .patch(`/api/mines/mineral-types/${typeId}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .send({ name: 'Đá thạch anh E2E (đã đổi tên)', syncMines: true })
      .expect(200);
    expect(renamed.body.syncedCount).toBe(1);

    // Multi-filter query: mineGroup + oldDistrict + grantMethod + status
    const filtered = await request(app.getHttpServer())
      .get('/api/mines')
      .query({
        mineGroup: 'Khoáng sản khác',
        oldDistrict: 'Huyện Cẩm Thủy',
        grantMethod: '66.4',
        status: 'CHUA_HOAT_DONG',
      })
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(filtered.body.items.some((m: any) => m.id === mineRes.body.id)).toBe(true);
    expect(filtered.body.items.find((m: any) => m.id === mineRes.body.id).mineralType).toBe(
      'Đá thạch anh E2E (đã đổi tên)',
    );
    expect(filtered.body.facets.oldDistricts.length).toBeGreaterThan(0);

    // CV blocked from deleting mineral type
    await request(app.getHttpServer())
      .delete(`/api/mines/mineral-types/${typeId}`)
      .set('Authorization', `Bearer ${cvAnh.token}`)
      .expect(403);

    // TP deletes mineral type while in use -> soft-deactivated
    const softRes = await request(app.getHttpServer())
      .delete(`/api/mines/mineral-types/${typeId}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(softRes.body.deactivated).toBe(true);

    // Cleanup test mine first, then hard-delete unused mineral type
    await prisma.mine.delete({ where: { id: mineRes.body.id } });
    const hardRes = await request(app.getHttpServer())
      .delete(`/api/mines/mineral-types/${typeId}`)
      .set('Authorization', `Bearer ${tp.token}`)
      .expect(200);
    expect(hardRes.body.deleted).toBe(true);
  });
});

