import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import {
  calendarDaysDiff,
  canViewTask,
  computeQuickUpdateColor,
  computeTaskVisualState,
  QuickUpdateColor,
  QuickUpdateItemSchema,
  TASK_VISUAL_STATES,
  TaskStatus as SharedTaskStatus,
  TaskVisualState,
  toVietnamDateKey,
  VISUAL_STATE_META,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TASK_INCLUDE } from '../tasks/tasks.service';

export interface TaskFilterQuery {
  visualState?: string;
  ownerId?: string;
  teamId?: string;
  type?: string;
  search?: string;
}

@Injectable()
export class ViewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async getScopedTasks(actor: AuthenticatedUser) {
    const tasks = await this.prisma.task.findMany({
      where: { status: { not: 'CANCELED' } },
      orderBy: [{ dueDate: 'asc' }, { seqNo: 'desc' }],
      include: TASK_INCLUDE,
    });

    const now = new Date();
    return tasks
      .filter((t) => canViewTask(actor, t))
      .map((t) => ({
        ...t,
        visualState: computeTaskVisualState(
          { status: t.status as SharedTaskStatus, dueDate: t.dueDate },
          now,
        ),
        quickUpdateColor: computeQuickUpdateColor(t.lastProgressUpdatedAt, now),
        daysRemaining: calendarDaysDiff(t.dueDate, now),
      }));
  }

  async getDashboard(actor: AuthenticatedUser) {
    const scoped = await this.getScopedTasks(actor);
    const active = scoped.filter((t) => t.status !== 'COMPLETED');
    const stateCounts: Record<TaskVisualState, number> = {
      ON_TRACK: 0,
      DUE_SOON: 0,
      OVERDUE: 0,
      PAUSED: 0,
      WAIT_TT: 0,
      WAIT_TP: 0,
      COMPLETED: 0,
    };
    const quickUpdateCounts: Record<QuickUpdateColor, number> = {
      GREEN: 0,
      YELLOW: 0,
      RED: 0,
    };

    for (const t of scoped) {
      stateCounts[t.visualState]++;
      if (t.status === 'IN_PROGRESS' || t.status === 'NOT_STARTED') {
        quickUpdateCounts[t.quickUpdateColor]++;
      }
    }

    const pendingMyApproval = scoped.filter((t) => {
      if (t.status === 'WAIT_TP') {
        return (
          actor.systemRole === 'TP' ||
          (actor.systemRole === 'PP' &&
            Boolean(actor.activeDelegation?.permissions.approve))
        );
      }
      if (t.status === 'WAIT_TT') {
        return Boolean(t.teamId && actor.ledTeamIds.includes(t.teamId) && actor.systemRole !== 'TP');
      }
      return false;
    });

    const urgentTasks = active
      .filter((t) => t.visualState === 'OVERDUE' || t.visualState === 'DUE_SOON' || t.hasBlocker)
      .slice(0, 8);

    return {
      totalVisible: scoped.length,
      totalActive: active.length,
      stateCounts,
      quickUpdateCounts,
      pendingApprovalCount: pendingMyApproval.length,
      pendingApprovals: pendingMyApproval.slice(0, 6),
      urgentTasks,
    };
  }

  async getTaskList(actor: AuthenticatedUser, query: TaskFilterQuery) {
    let scoped = await this.getScopedTasks(actor);

    // Search, team, type filters apply before state & member counts so badges stay truthful
    if (query.teamId) {
      scoped = scoped.filter((t) => t.teamId === query.teamId);
    }
    if (query.type) {
      scoped = scoped.filter((t) => t.type === query.type);
    }
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      scoped = scoped.filter(
        (t) =>
          t.code.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          (t.docInNo ?? '').toLowerCase().includes(q) ||
          (t.orgName ?? '').toLowerCase().includes(q) ||
          t.owner.fullName.toLowerCase().includes(q),
      );
    }

    // Per-member counts for collapsible Member Icon-Rail
    const memberCounts: Record<string, number> = {};
    for (const t of scoped) {
      memberCounts[t.ownerId] = (memberCounts[t.ownerId] ?? 0) + 1;
    }

    const memberFiltered = query.ownerId
      ? scoped.filter(
          (t) => t.ownerId === query.ownerId || t.coOwnerIds.includes(query.ownerId!),
        )
      : scoped;

    const stateCounts: Record<'ALL' | TaskVisualState, number> = {
      ALL: memberFiltered.length,
      ON_TRACK: 0,
      DUE_SOON: 0,
      OVERDUE: 0,
      PAUSED: 0,
      WAIT_TT: 0,
      WAIT_TP: 0,
      COMPLETED: 0,
    };
    for (const t of memberFiltered) {
      stateCounts[t.visualState]++;
    }

    const items =
      query.visualState && query.visualState !== 'ALL'
        ? memberFiltered.filter((t) => t.visualState === query.visualState)
        : memberFiltered;

    return {
      items,
      stateCounts,
      memberCounts,
      total: items.length,
    };
  }

  /**
   * My Tasks view (PRD Section 3.1 & M03):
   * - ownedActive: active tasks owned by current user
   * - coOwnedActive: active tasks where current user is co-owner (completed co-owned tasks are excluded!)
   * - completed: completed tasks owned or co-owned by current user
   */
  async getMyTasks(actor: AuthenticatedUser) {
    const scoped = await this.getScopedTasks(actor);
    const ownedActive = scoped.filter(
      (t) => t.ownerId === actor.id && t.status !== 'COMPLETED',
    );
    const coOwnedActive = scoped.filter(
      (t) =>
        t.ownerId !== actor.id &&
        t.coOwnerIds.includes(actor.id) &&
        t.status !== 'COMPLETED',
    );
    const completed = scoped.filter(
      (t) =>
        t.status === 'COMPLETED' &&
        (t.ownerId === actor.id || t.coOwnerIds.includes(actor.id)),
    );

    return {
      ownedActive,
      coOwnedActive,
      completed,
      counts: {
        ownedActive: ownedActive.length,
        coOwnedActive: coOwnedActive.length,
        completed: completed.length,
      },
    };
  }

  /**
   * Daily Quick Update before 16:30 (Điều 12.1 & PRD Section 4.3.B).
   * Returns active tasks owned by the current user sorted by urgency (RED -> YELLOW -> GREEN).
   */
  async getQuickUpdateList(actor: AuthenticatedUser) {
    const scoped = await this.getScopedTasks(actor);
    const mine = scoped.filter(
      (t) =>
        t.ownerId === actor.id &&
        (t.status === 'NOT_STARTED' || t.status === 'IN_PROGRESS'),
    );

    const priorityOrder: Record<QuickUpdateColor, number> = {
      RED: 0,
      YELLOW: 1,
      GREEN: 2,
    };

    mine.sort((a, b) => {
      const diff = priorityOrder[a.quickUpdateColor] - priorityOrder[b.quickUpdateColor];
      if (diff !== 0) return diff;
      return a.daysRemaining - b.daysRemaining;
    });

    const summary = {
      GREEN: mine.filter((t) => t.quickUpdateColor === 'GREEN').length,
      YELLOW: mine.filter((t) => t.quickUpdateColor === 'YELLOW').length,
      RED: mine.filter((t) => t.quickUpdateColor === 'RED').length,
      total: mine.length,
    };

    return { items: mine, summary };
  }

  async submitQuickUpdate(
    actor: AuthenticatedUser,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = QuickUpdateItemSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật nhanh không hợp lệ.',
      );
    }

    const input = parsed.data;
    const task = await this.prisma.task.findUnique({
      where: { id: input.taskId },
      include: TASK_INCLUDE,
    });
    if (!task) {
      throw new BadRequestException('Không tìm thấy nhiệm vụ.');
    }

    await assertActionAllowed({
      actor,
      action: 'edit_task_execution',
      ctx: {
        ownerId: task.ownerId,
        coOwnerIds: task.coOwnerIds,
        teamId: task.teamId,
        teamLeaderId: task.team?.leaderId ?? null,
      },
      auditService: this.auditService,
      resourceType: 'task',
      resourceId: task.id,
      ipAddress,
    });

    if (task.status === 'COMPLETED' || task.status === 'CANCELED') {
      throw new BadRequestException('Nhiệm vụ đã đóng, không thể cập nhật tiến độ.');
    }

    const now = new Date();
    const updated = await this.prisma.task.update({
      where: { id: task.id },
      data: {
        status: task.status === 'NOT_STARTED' ? 'IN_PROGRESS' : task.status,
        progressPct: input.progressPct,
        hasBlocker: input.hasBlocker,
        blockerNote: input.hasBlocker ? (input.blockerNote ?? null) : null,
        lastProgressUpdatedAt: now,
      },
      include: TASK_INCLUDE,
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: task.id,
        actorId: actor.id,
        logType: 'PROGRESS',
        content: `Cập nhật nhanh tiến độ 16h30: ${input.progressPct}%${
          input.hasBlocker ? ` [CÓ VƯỚNG MẮC: ${input.blockerNote ?? 'Chưa nêu chi tiết'}]` : ''
        }${input.note ? ` — ${input.note}` : ''}`,
      },
    });

    return {
      ...updated,
      visualState: computeTaskVisualState(
        { status: updated.status as SharedTaskStatus, dueDate: updated.dueDate },
        now,
      ),
      quickUpdateColor: computeQuickUpdateColor(updated.lastProgressUpdatedAt, now),
    };
  }

  /**
   * ExcelJS export preserving exact 7 status colors + AutoFilter + Summary sheet (PRD M03).
   */
  async exportTasksExcel(
    actor: AuthenticatedUser,
    query: TaskFilterQuery,
  ): Promise<Buffer> {
    const { items, stateCounts } = await this.getTaskList(actor, query);

    const wb = new ExcelJS.Workbook();
    wb.creator = 'QLCV Phòng Địa chất và Khoáng sản – Sở Công Thương Thanh Hóa';
    wb.created = new Date();

    const ws = wb.addWorksheet('Danh sách nhiệm vụ', {
      views: [{ state: 'frozen', ySplit: 2 }],
    });

    ws.mergeCells('A1:J1');
    const titleCell = ws.getCell('A1');
    titleCell.value = `DANH SÁCH NHIỆM VỤ PHÒNG ĐỊA CHẤT VÀ KHOÁNG SẢN (Xuất ngày ${toVietnamDateKey(new Date())})`;
    titleCell.font = { name: 'Be Vietnam Pro', size: 13, bold: true, color: { argb: 'FF1E3A8A' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getRow(1).height = 28;

    const headers = [
      'Mã NV',
      'Tên nhiệm vụ',
      'Loại',
      'Tổ công tác',
      'Chủ trì',
      'Số VB đến / Một cửa',
      'Hạn hoàn thành',
      'Tiến độ (%)',
      'Tình trạng',
      'Vướng mắc / Ghi chú',
    ];
    const headerRow = ws.addRow(headers);
    headerRow.font = { name: 'Be Vietnam Pro', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    headerRow.height = 24;

    ws.columns = [
      { width: 12 },
      { width: 48 },
      { width: 14 },
      { width: 32 },
      { width: 22 },
      { width: 20 },
      { width: 15 },
      { width: 12 },
      { width: 18 },
      { width: 34 },
    ];

    for (const t of items) {
      const meta = VISUAL_STATE_META[t.visualState];
      const row = ws.addRow([
        t.code,
        t.title,
        t.type,
        t.team?.name ?? 'Nhiệm vụ trực tiếp',
        t.owner.fullName,
        t.docInNo ?? t.oneStopCode ?? '',
        toVietnamDateKey(t.dueDate),
        t.progressPct,
        meta.label,
        t.hasBlocker ? `[Vướng mắc] ${t.blockerNote ?? ''}` : (t.tpNote ?? t.ttNote ?? ''),
      ]);

      row.eachCell((cell) => {
        cell.font = { name: 'Be Vietnam Pro', size: 10 };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: meta.excelArgb },
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        };
        cell.alignment = { vertical: 'middle', wrapText: true };
      });
    }

    ws.autoFilter = {
      from: { row: 2, column: 1 },
      to: { row: Math.max(2, items.length + 2), column: headers.length },
    };

    // Sheet 2: Summary Sheet
    const summaryWs = wb.addWorksheet('Tổng hợp tình trạng');
    summaryWs.addRow(['Tình trạng nhiệm vụ', 'Số lượng']);
    summaryWs.getRow(1).font = { name: 'Be Vietnam Pro', size: 11, bold: true };
    summaryWs.columns = [{ width: 28 }, { width: 16 }];

    for (const st of TASK_VISUAL_STATES) {
      const meta = VISUAL_STATE_META[st];
      const r = summaryWs.addRow([meta.label, stateCounts[st]]);
      r.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: meta.excelArgb },
        };
      });
    }
    const totalRow = summaryWs.addRow(['TỔNG CỘNG', stateCounts.ALL]);
    totalRow.font = { name: 'Be Vietnam Pro', size: 11, bold: true };

    const arrayBuffer = await wb.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }
}
