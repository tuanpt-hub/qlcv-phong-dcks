import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import {
  calendarDaysDiff,
  canDo,
  toVietnamDateKey,
  UpsertMineSchema,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const TRACKED_FIELDS = [
  'name',
  'mineralType',
  'commune',
  'areaHa',
  'coordsVn2000',
  'companyName',
  'licenseNo',
  'issuer',
  'issueDate',
  'expiryDate',
  'reserveTotal',
  'reserveRemaining',
  'capacityYear',
  'grantMethod',
  'status',
  'ownerId',
] as const;

export interface MineHistoryEntry {
  at: string;
  actorId: string;
  actorName: string;
  action: 'CREATE' | 'UPDATE' | 'UNDO';
  summary: string;
  changes?: Array<{ field: string; oldVal: unknown; newVal: unknown }>;
  previousSnapshot?: Record<string, unknown>;
}

@Injectable()
export class MinesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private serializeField(val: unknown): unknown {
    if (val instanceof Date) return toVietnamDateKey(val);
    return val ?? null;
  }

  private enrichMine<
    T extends {
      expiryDate: Date | null;
      history: Prisma.JsonValue;
    },
  >(mine: T) {
    const now = new Date();
    const daysUntilExpiry = mine.expiryDate
      ? calendarDaysDiff(mine.expiryDate, now)
      : null;
    const isExpired = daysUntilExpiry !== null && daysUntilExpiry < 0;
    const isExpiringSoon =
      daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 180;
    const history = (
      Array.isArray(mine.history) ? mine.history : []
    ) as unknown as MineHistoryEntry[];

    return {
      ...mine,
      daysUntilExpiry,
      isExpired,
      isExpiringSoon,
      history,
    };
  }

  async list(actor: AuthenticatedUser, search?: string, expiringOnly?: boolean) {
    const mines = await this.prisma.mine.findMany({
      where: { isDeleted: false },
      orderBy: [{ expiryDate: 'asc' }, { name: 'asc' }],
      include: {
        owner: { select: { id: true, fullName: true, officialTitle: true } },
        updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    let enriched = mines.map((m) => this.enrichMine(m));
    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      enriched = enriched.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.commune.toLowerCase().includes(q) ||
          m.mineralType.toLowerCase().includes(q) ||
          (m.companyName ?? '').toLowerCase().includes(q) ||
          (m.licenseNo ?? '').toLowerCase().includes(q),
      );
    }
    if (expiringOnly) {
      enriched = enriched.filter((m) => m.isExpiringSoon || m.isExpired);
    }

    return {
      items: enriched,
      summary: {
        total: enriched.length,
        expiringSoon: enriched.filter((m) => m.isExpiringSoon).length,
        expired: enriched.filter((m) => m.isExpired).length,
      },
      permissions: {
        canEdit: canDo(actor, 'edit_mine').allowed,
        canDeleteUndo: canDo(actor, 'delete_mine').allowed,
      },
    };
  }

  async create(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'edit_mine',
      auditService: this.auditService,
      resourceType: 'mine',
      ipAddress,
    });

    const parsed = UpsertMineSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin mỏ khoáng sản không hợp lệ.',
      );
    }
    const input = parsed.data;
    const now = new Date();

    const initialHistory: MineHistoryEntry[] = [
      {
        at: now.toISOString(),
        actorId: actor.id,
        actorName: actor.fullName,
        action: 'CREATE',
        summary: `Thêm mới mỏ khoáng sản "${input.name}"`,
      },
    ];

    const created = await this.prisma.mine.create({
      data: {
        name: input.name,
        mineralType: input.mineralType,
        commune: input.commune,
        areaHa: input.areaHa ?? null,
        coordsVn2000: input.coordsVn2000 ?? null,
        companyName: input.companyName ?? null,
        licenseNo: input.licenseNo ?? null,
        issuer: input.issuer ?? null,
        issueDate: input.issueDate ? new Date(input.issueDate) : null,
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
        reserveTotal: input.reserveTotal ?? null,
        reserveRemaining: input.reserveRemaining ?? null,
        capacityYear: input.capacityYear ?? null,
        grantMethod: input.grantMethod ?? null,
        status: input.status,
        ownerId: input.ownerId ?? actor.id,
        updatedById: actor.id,
        history: initialHistory as unknown as Prisma.InputJsonValue,
      },
      include: {
        owner: { select: { id: true, fullName: true, officialTitle: true } },
        updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    await this.notifyTpOfMineChange(actor, created.name, 'thêm mới');
    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'edit_mine',
      resourceType: 'mine',
      resourceId: created.id,
      outcome: 'ALLOWED',
      reason: `Thêm mới mỏ khoáng sản: ${created.name}`,
      ipAddress,
    });

    return this.enrichMine(created);
  }

  async update(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'edit_mine',
      auditService: this.auditService,
      resourceType: 'mine',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.mine.findFirst({
      where: { id, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ mỏ khoáng sản.');

    const parsed = UpsertMineSchema.partial().safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin cập nhật mỏ không hợp lệ.',
      );
    }

    const input = parsed.data;
    const nextData: Record<string, unknown> = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.mineralType !== undefined ? { mineralType: input.mineralType } : {}),
      ...(input.commune !== undefined ? { commune: input.commune } : {}),
      ...(input.areaHa !== undefined ? { areaHa: input.areaHa } : {}),
      ...(input.coordsVn2000 !== undefined ? { coordsVn2000: input.coordsVn2000 } : {}),
      ...(input.companyName !== undefined ? { companyName: input.companyName } : {}),
      ...(input.licenseNo !== undefined ? { licenseNo: input.licenseNo } : {}),
      ...(input.issuer !== undefined ? { issuer: input.issuer } : {}),
      ...(input.issueDate !== undefined
        ? { issueDate: input.issueDate ? new Date(input.issueDate) : null }
        : {}),
      ...(input.expiryDate !== undefined
        ? { expiryDate: input.expiryDate ? new Date(input.expiryDate) : null }
        : {}),
      ...(input.reserveTotal !== undefined ? { reserveTotal: input.reserveTotal } : {}),
      ...(input.reserveRemaining !== undefined
        ? { reserveRemaining: input.reserveRemaining }
        : {}),
      ...(input.capacityYear !== undefined ? { capacityYear: input.capacityYear } : {}),
      ...(input.grantMethod !== undefined ? { grantMethod: input.grantMethod } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
    };

    const changes: Array<{ field: string; oldVal: unknown; newVal: unknown }> = [];
    const previousSnapshot: Record<string, unknown> = {};
    for (const f of TRACKED_FIELDS) {
      previousSnapshot[f] = this.serializeField((existing as any)[f]);
      if (f in nextData) {
        const oldVal = this.serializeField((existing as any)[f]);
        const newVal = this.serializeField(nextData[f]);
        if (oldVal !== newVal) {
          changes.push({ field: f, oldVal, newVal });
        }
      }
    }

    const prevHistory = (
      Array.isArray(existing.history) ? existing.history : []
    ) as unknown as MineHistoryEntry[];

    const newEntry: MineHistoryEntry = {
      at: new Date().toISOString(),
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'UPDATE',
      summary:
        changes.length > 0
          ? `Cập nhật ${changes.length} trường (${changes.map((c) => `${c.field}: ${c.oldVal ?? '—'} → ${c.newVal ?? '—'}`).join('; ')})`
          : 'Lưu kiểm tra không thay đổi trường dữ liệu',
      changes,
      previousSnapshot,
    };

    const updated = await this.prisma.mine.update({
      where: { id },
      data: {
        ...nextData,
        updatedById: actor.id,
        history: [newEntry, ...prevHistory].slice(0, 50) as unknown as Prisma.InputJsonValue,
      },
      include: {
        owner: { select: { id: true, fullName: true, officialTitle: true } },
        updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    await this.notifyTpOfMineChange(actor, updated.name, 'cập nhật');
    return this.enrichMine(updated);
  }

  /**
   * Undo last edit on a mine — STRICTLY TP ONLY (PRD Section 3.2).
   */
  async undoLastChange(actor: AuthenticatedUser, id: string, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'undo_mine',
      auditService: this.auditService,
      resourceType: 'mine',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.mine.findFirst({
      where: { id, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ mỏ.');

    const history = (
      Array.isArray(existing.history) ? existing.history : []
    ) as unknown as MineHistoryEntry[];
    const lastUpdate = history.find((h) => h.action === 'UPDATE' && h.previousSnapshot);
    if (!lastUpdate?.previousSnapshot) {
      throw new BadRequestException('Không có bản ghi cập nhật trước đó để hoàn tác.');
    }

    const snap = lastUpdate.previousSnapshot;
    const undoEntry: MineHistoryEntry = {
      at: new Date().toISOString(),
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'UNDO',
      summary: `Trưởng phòng hoàn tác lần sửa ngày ${lastUpdate.at.slice(0, 10)} của ${lastUpdate.actorName}`,
    };

    const restored = await this.prisma.mine.update({
      where: { id },
      data: {
        name: String(snap.name ?? existing.name),
        mineralType: String(snap.mineralType ?? existing.mineralType),
        commune: String(snap.commune ?? existing.commune),
        areaHa: typeof snap.areaHa === 'number' ? snap.areaHa : null,
        coordsVn2000: (snap.coordsVn2000 as string | null) ?? null,
        companyName: (snap.companyName as string | null) ?? null,
        licenseNo: (snap.licenseNo as string | null) ?? null,
        issuer: (snap.issuer as string | null) ?? null,
        issueDate: snap.issueDate ? new Date(`${snap.issueDate}T00:00:00Z`) : null,
        expiryDate: snap.expiryDate ? new Date(`${snap.expiryDate}T00:00:00Z`) : null,
        reserveTotal: (snap.reserveTotal as string | null) ?? null,
        reserveRemaining: (snap.reserveRemaining as string | null) ?? null,
        capacityYear: (snap.capacityYear as string | null) ?? null,
        grantMethod: (snap.grantMethod as string | null) ?? null,
        status: String(snap.status ?? existing.status),
        ownerId: (snap.ownerId as string | null) ?? existing.ownerId,
        updatedById: actor.id,
        history: [undoEntry, ...history].slice(0, 50) as unknown as Prisma.InputJsonValue,
      },
      include: {
        owner: { select: { id: true, fullName: true, officialTitle: true } },
        updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'undo_mine',
      resourceType: 'mine',
      resourceId: id,
      outcome: 'ALLOWED',
      reason: `Hoàn tác dữ liệu mỏ ${restored.name}`,
      ipAddress,
    });

    return this.enrichMine(restored);
  }

  /**
   * Soft delete mine — STRICTLY TP ONLY (PRD Section 3.2 & Section 8.2).
   */
  async softDelete(actor: AuthenticatedUser, id: string, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'delete_mine',
      auditService: this.auditService,
      resourceType: 'mine',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.mine.findFirst({
      where: { id, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ mỏ.');

    await this.prisma.mine.update({
      where: { id },
      data: { isDeleted: true, updatedById: actor.id },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'delete_mine',
      resourceType: 'mine',
      resourceId: id,
      outcome: 'ALLOWED',
      reason: `Ẩn/xóa mềm hồ sơ mỏ: ${existing.name}`,
      ipAddress,
    });

    return { deleted: true };
  }

  /**
   * Quick-create a linked review task for an expiring mine (<= 6 months).
   */
  async createReviewTask(actor: AuthenticatedUser, mineId: string, ipAddress?: string) {
    const mine = await this.prisma.mine.findFirst({
      where: { id: mineId, isDeleted: false },
      include: { owner: { select: { id: true, fullName: true } } },
    });
    if (!mine) throw new NotFoundException('Không tìm thấy hồ sơ mỏ.');

    const targetOwnerId = mine.ownerId ?? actor.id;
    const isSelf = targetOwnerId === actor.id && actor.systemRole !== 'TP';
    await assertActionAllowed({
      actor,
      action: isSelf ? 'self_create_task' : 'assign_any',
      ctx: { targetAssigneeId: targetOwnerId },
      auditService: this.auditService,
      resourceType: 'task',
      resourceId: mine.id,
      ipAddress,
    });

    const now = new Date();
    const dueDate = new Date(now.getTime() + 14 * 86_400_000);

    const created = await this.prisma.$transaction(async (tx) => {
      const seqResult = await tx.$queryRaw<Array<{ next_seq: bigint }>>`
        SELECT nextval(pg_get_serial_sequence('tasks', 'seq_no')) AS next_seq
      `;
      const seqNo = Number(seqResult[0].next_seq);
      const code = `NV-${String(seqNo).padStart(4, '0')}`;

      const task = await tx.task.create({
        data: {
          seqNo,
          code,
          title: `Rà soát giấy phép sắp hết hạn (${mine.licenseNo ?? 'GP KTKS'}) — ${mine.name}`,
          type: 'KIEM_TRA',
          source: isSelf ? 'SELF' : 'TP_ASSIGN',
          priority: 'HIGH',
          mineId: mine.id,
          orgName: mine.companyName,
          ownerId: targetOwnerId,
          createdById: actor.id,
          startDate: now,
          dueDate,
          status: 'NOT_STARTED',
          checklist: [
            { id: '1', text: 'Kiểm tra trữ lượng còn lại & nghĩa vụ tài chính của doanh nghiệp', done: false },
            { id: '2', text: 'Thông báo hướng dẫn gia hạn hoặc lập đề án đóng cửa mỏ trên eOffice', done: false },
          ],
        },
        select: { id: true, code: true, title: true, ownerId: true, mineId: true },
      });

      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          logType: 'ASSIGN',
          content: `Tạo nhanh nhiệm vụ rà soát mỏ sắp hết hạn giấy phép (${mine.name}).`,
        },
      });

      return task;
    });

    return created;
  }

  async exportExcel(actor: AuthenticatedUser): Promise<Buffer> {
    const { items } = await this.list(actor);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('CSDL Mỏ khoáng sản', {
      views: [{ state: 'frozen', ySplit: 2 }],
    });

    ws.mergeCells('A1:K1');
    ws.getCell('A1').value = `CƠ SỞ DỮ LIỆU MỎ KHOÁNG SẢN PHÒNG ĐCKS (Xuất ngày ${toVietnamDateKey(new Date())})`;
    ws.getCell('A1').font = { name: 'Be Vietnam Pro', size: 12, bold: true };

    const headers = [
      'Tên mỏ',
      'Loại khoáng sản',
      'Xã/Phường, Địa bàn',
      'Diện tích (ha)',
      'Doanh nghiệp',
      'Số Giấy phép',
      'Hết hạn GP',
      'Trữ lượng còn lại',
      'Công suất/năm',
      'Trạng thái',
      'Cán bộ theo dõi',
    ];
    const hRow = ws.addRow(headers);
    hRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    ws.columns = [
      { width: 32 },
      { width: 22 },
      { width: 28 },
      { width: 13 },
      { width: 28 },
      { width: 16 },
      { width: 14 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 22 },
    ];

    for (const m of items) {
      const row = ws.addRow([
        m.name,
        m.mineralType,
        m.commune,
        m.areaHa ?? '',
        m.companyName ?? '',
        m.licenseNo ?? '',
        m.expiryDate ? toVietnamDateKey(m.expiryDate) : '',
        m.reserveRemaining ?? '',
        m.capacityYear ?? '',
        m.status,
        m.owner?.fullName ?? '',
      ]);
      if (m.isExpired || m.isExpiringSoon) {
        row.eachCell((cell) => {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: m.isExpired ? 'FFFEF2F2' : 'FFFFFBEB' },
          };
        });
      }
    }

    const buf = await wb.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  private async notifyTpOfMineChange(
    actor: AuthenticatedUser,
    mineName: string,
    verb: string,
  ) {
    if (actor.systemRole === 'TP') return;
    const tps = await this.prisma.user.findMany({
      where: { systemRole: 'TP', isActive: true },
      select: { id: true },
    });
    for (const tp of tps) {
      await this.prisma.notification.create({
        data: {
          userId: tp.id,
          title: `${actor.fullName} vừa ${verb} CSDL mỏ (Điều 14.2)`,
          body: `Hồ sơ mỏ: ${mineName}`,
          link: '/mines',
        },
      });
    }
  }
}
