import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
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
import { toAvatarReferenceUrl } from '../../common/utils/avatar.util';
import { sanitizeExcelCell } from '../../common/utils/excel.util';
import { AuditService } from '../audit/audit.service';
import { TASK_INCLUDE, TASK_LIST_INCLUDE } from '../tasks/tasks.service';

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

  private buildRoleScopeWhere(actor: AuthenticatedUser): Prisma.TaskWhereInput {
    const canSeeFullDept =
      actor.systemRole === 'TP' ||
      actor.systemRole === 'PP' ||
      actor.systemRole === 'LDS' ||
      actor.systemRole === 'ADMIN';
    if (canSeeFullDept) return {};

    const orClauses: Prisma.TaskWhereInput[] = [
      { ownerId: actor.id },
      { coOwnerIds: { has: actor.id } },
    ];
    if (actor.ledTeamIds.length > 0) {
      orClauses.push({ teamId: { in: actor.ledTeamIds } });
      orClauses.push({ watcherIds: { has: actor.id } });
    }
    return { OR: orClauses };
  }

  private async getScopedTasks(
    actor: AuthenticatedUser,
    extraWhere?: Prisma.TaskWhereInput,
  ) {
    const scopeWhere = this.buildRoleScopeWhere(actor);
    const tasks = await this.prisma.task.findMany({
      where: {
        status: { not: 'CANCELED' },
        ...scopeWhere,
        ...(extraWhere ?? {}),
      },
      orderBy: [{ dueDate: 'asc' }, { seqNo: 'desc' }],
      include: TASK_LIST_INCLUDE,
    });

    const now = new Date();
    const visible = tasks.filter((t) => canViewTask(actor, t));
    const allCoOwnerIds = [
      ...new Set(visible.flatMap((t) => t.coOwnerIds ?? [])),
    ];
    const coOwnerUsers =
      allCoOwnerIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: allCoOwnerIds } },
            select: { id: true, fullName: true, officialTitle: true },
          })
        : [];
    const coOwnerMap = new Map(coOwnerUsers.map((u) => [u.id, u]));

    return visible.map((t) => ({
      ...t,
      coOwners: (t.coOwnerIds ?? [])
        .map((uid) => coOwnerMap.get(uid))
        .filter(
          (u): u is { id: string; fullName: string; officialTitle: string } =>
            Boolean(u),
        ),
      visualState: computeTaskVisualState(
        { status: t.status as SharedTaskStatus, dueDate: t.dueDate },
        now,
      ),
      quickUpdateColor: computeQuickUpdateColor(t.lastProgressUpdatedAt, now),
      daysRemaining: calendarDaysDiff(t.dueDate, now),
    }));
  }

  async getDashboard(actor: AuthenticatedUser) {
    const now = new Date();

    // Compute current week Monday in VN timezone (UTC+7)
    const todayKey = toVietnamDateKey(now);
    const [y, m, d] = todayKey.split('-').map(Number);
    const vnTodayUtc = new Date(Date.UTC(y, m - 1, d));
    const jsDow = vnTodayUtc.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = jsDow === 0 ? -6 : 1 - jsDow;
    const mondayUtc = new Date(vnTodayUtc.getTime() + mondayOffset * 86_400_000);
    const weekStartDate = mondayUtc.toISOString().slice(0, 10);
    const mondayVnStart = new Date(`${weekStartDate}T00:00:00+07:00`);
    const in180Days = new Date(now.getTime() + 180 * 86_400_000);

    const canSeeFullDept =
      actor.systemRole === 'TP' ||
      actor.systemRole === 'PP' ||
      actor.systemRole === 'LDS' ||
      actor.systemRole === 'ADMIN';

    const allowedTeamIds = [...new Set([...actor.ledTeamIds, ...actor.memberTeamIds])];

    // Run primary data queries in parallel instead of sequentially after getScopedTasks
    const [
      scoped,
      expiringMines,
      teams,
      weekSchedules,
      deptStaff,
      avatarUsers,
    ] = await Promise.all([
      this.getScopedTasks(actor),
      this.prisma.mine.findMany({
        where: {
          isDeleted: false,
          expiryDate: { lte: in180Days },
        },
        orderBy: { expiryDate: 'asc' },
        select: { id: true, name: true, companyName: true, expiryDate: true },
        take: 100,
      }),
      this.prisma.team.findMany({
        where: {
          isArchived: false,
          ...(canSeeFullDept ? {} : { id: { in: allowedTeamIds } }),
        },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          type: true,
          progressPct: true,
        },
      }),
      this.prisma.schedule.findMany({
        where: { weekStartDate: mondayUtc },
        orderBy: [{ dayOfWeek: 'asc' }, { slot: 'asc' }],
        include: {
          user: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.user.findMany({
        where: {
          isActive: true,
          systemRole: { in: ['TP', 'PP', 'CV'] },
        },
        orderBy: [{ systemRole: 'asc' }, { fullName: 'asc' }],
        select: {
          id: true,
          fullName: true,
          officialTitle: true,
          systemRole: true,
          updatedAt: true,
          teamMemberships: { select: { teamId: true } },
          ledTeams: { where: { isArchived: false }, select: { id: true } },
        },
      }),
      this.prisma.user.findMany({
        where: {
          isActive: true,
          systemRole: { in: ['TP', 'PP', 'CV'] },
          avatarUrl: { not: null },
        },
        select: { id: true },
      }),
    ]);

    const scopedIds = scoped.map((t) => t.id);
    const recentLogs =
      scopedIds.length > 0
        ? await this.prisma.taskLog.findMany({
            where: {
              createdAt: { gte: mondayVnStart },
              taskId: { in: scopedIds },
            },
            select: { logType: true, createdAt: true },
          })
        : [];

    const active = scoped.filter((t) => t.status !== 'COMPLETED');
    const completed = scoped.filter((t) => t.status === 'COMPLETED');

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

    // PRD Section 4.1: On-time is evaluated at reportSubmittedAt <= dueDate in Vietnam date
    // (consistent with ReportsService — never penalizing TT/TP approval wait time)
    const onTimeCompleted = completed.filter((t) => {
      const refDate = t.reportSubmittedAt ?? t.completedAt;
      if (!refDate) return true;
      return calendarDaysDiff(t.dueDate, refDate) >= 0;
    }).length;
    const onTimeRatePct =
      completed.length > 0
        ? Math.round((onTimeCompleted / completed.length) * 100)
        : 100;

    const pendingMyApproval = scoped.filter((t) => {
      if (t.status === 'WAIT_TP') {
        return (
          actor.systemRole === 'TP' ||
          (actor.systemRole === 'PP' &&
            Boolean(actor.activeDelegation?.permissions.approve))
        );
      }
      if (t.status === 'WAIT_TT') {
        return Boolean(
          t.teamId &&
            actor.ledTeamIds.includes(t.teamId) &&
            actor.systemRole !== 'TP',
        );
      }
      return false;
    });

    const blockerTasks = active.filter((t) => t.hasBlocker);
    const urgentTasks = active
      .filter(
        (t) =>
          t.hasBlocker ||
          t.visualState === 'OVERDUE' ||
          t.visualState === 'DUE_SOON',
      )
      .sort(
        (a, b) =>
          Number(b.hasBlocker) - Number(a.hasBlocker) ||
          a.daysRemaining - b.daysRemaining,
      )
      .slice(0, 8);

    // Expiring mines summary
    const expiredMinesCount = expiringMines.filter(
      (mn) => mn.expiryDate && mn.expiryDate.getTime() < now.getTime(),
    ).length;
    const expiringMinesSummary = {
      count: expiringMines.length,
      expiredCount: expiredMinesCount,
      expiringSoonCount: expiringMines.length - expiredMinesCount,
      topLabels: expiringMines.slice(0, 2).map((mn) => {
        const diff = mn.expiryDate ? calendarDaysDiff(mn.expiryDate, now) : null;
        const label = mn.name || mn.companyName || 'Hồ sơ mỏ';
        if (diff !== null && diff < 0) return `${label} (hết hạn)`;
        if (diff !== null) {
          return `${label} (còn ${Math.max(1, Math.round(diff / 30))} tháng)`;
        }
        return label;
      }),
    };

    // Weekly schedule preview grouped by dayOfWeek 0..6, ordered by startTime ascending
    const deptStaffIdSet = new Set(deptStaff.map((u) => u.id));
    const registeredUserIds = new Set(
      weekSchedules
        .filter((s) => deptStaffIdSet.has(s.userId))
        .map((s) => s.userId),
    );
    const toStartMinutes = (
      startTime: string | null | undefined,
      slot: 'AM' | 'PM',
    ) => {
      if (startTime && /^\d{2}:\d{2}$/.test(startTime)) {
        const [h, min] = startTime.split(':').map(Number);
        return h * 60 + min;
      }
      return slot === 'AM' ? 8 * 60 : 14 * 60;
    };
    const scheduleDays = Array.from({ length: 7 }, (_, idx) => {
      const dt = new Date(mondayUtc.getTime() + idx * 86_400_000);
      const dayItems = weekSchedules
        .filter((s) => s.dayOfWeek === idx && s.type !== 'KHONG_CO_LICH')
        .sort(
          (a, b) =>
            toStartMinutes(a.startTime, a.slot) -
            toStartMinutes(b.startTime, b.slot),
        )
        .slice(0, 4)
        .map((s) => ({
          id: s.id,
          dayOfWeek: s.dayOfWeek,
          slot: s.slot,
          startTime: s.startTime ?? null,
          type: s.type,
          content: s.content,
          userName: s.user.fullName,
        }));
      return {
        dayOfWeek: idx,
        dateKey: dt.toISOString().slice(0, 10),
        dayNumber: dt.getUTCDate(),
        items: dayItems,
      };
    });

    // Scoped staff workload (respects PRD visibility, excludes ADMIN, uses lightweight avatar URL)
    const avatarUserSet = new Set(avatarUsers.map((u) => u.id));
    const visibleStaff = canSeeFullDept
      ? deptStaff
      : actor.ledTeamIds.length > 0
        ? deptStaff.filter(
            (u) =>
              u.id === actor.id ||
              u.teamMemberships.some((tm) => actor.ledTeamIds.includes(tm.teamId)) ||
              u.ledTeams.some((lt) => actor.ledTeamIds.includes(lt.id)),
          )
        : deptStaff.filter((u) => u.id === actor.id);

    const staffWorkload = visibleStaff.map((u) => {
      const mine = active.filter((t) => t.ownerId === u.id);
      return {
        id: u.id,
        fullName: u.fullName,
        officialTitle: u.officialTitle,
        avatarUrl: toAvatarReferenceUrl(
          u.id,
          avatarUserSet.has(u.id),
          u.updatedAt,
        ),
        activeCount: mine.length,
        overdueCount: mine.filter((t) => t.visualState === 'OVERDUE').length,
        dueSoonCount: mine.filter((t) => t.visualState === 'DUE_SOON').length,
        onTrackCount: mine.filter(
          (t) => t.visualState !== 'OVERDUE' && t.visualState !== 'DUE_SOON',
        ).length,
      };
    });

    // 7-day stacked activity chart (T2..CN of current week in VN timezone)
    const dayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    const activity7Days = Array.from({ length: 7 }, (_, idx) => {
      const dt = new Date(mondayUtc.getTime() + idx * 86_400_000);
      const dk = dt.toISOString().slice(0, 10);
      const updated = recentLogs.filter(
        (l) =>
          toVietnamDateKey(l.createdAt) === dk &&
          (l.logType === 'PROGRESS' ||
            l.logType === 'COMMENT' ||
            l.logType === 'STATUS'),
      ).length;
      const assigned = scoped.filter(
        (t) => toVietnamDateKey(t.createdAt) === dk,
      ).length;
      const completedOnDay = completed.filter(
        (t) => t.completedAt && toVietnamDateKey(t.completedAt) === dk,
      ).length;
      return {
        label: dayLabels[idx],
        dateKey: dk,
        completed: completedOnDay,
        updated,
        assigned,
      };
    });

    // Accurate visible non-canceled task counts per team
    const visibleCountByTeam = new Map<string, number>();
    for (const t of scoped) {
      if (t.teamId) {
        visibleCountByTeam.set(
          t.teamId,
          (visibleCountByTeam.get(t.teamId) ?? 0) + 1,
        );
      }
    }

    // Quick Kanban buckets (exact 4 lanes matching prototype)
    const kanban = {
      inProgress: scoped
        .filter((t) => t.status === 'IN_PROGRESS' || t.status === 'NOT_STARTED')
        .slice(0, 6),
      paused: scoped.filter((t) => t.status === 'PAUSED').slice(0, 6),
      waitingApproval: scoped
        .filter((t) => t.status === 'WAIT_TT' || t.status === 'WAIT_TP')
        .slice(0, 6),
      completed: completed.slice(0, 6),
    };

    return {
      totalVisible: scoped.length,
      totalActive: active.length,
      stateCounts,
      quickUpdateCounts,
      pendingApprovalCount: pendingMyApproval.length,
      pendingApprovals: pendingMyApproval.slice(0, 6),
      urgentTasks,
      onTimeRatePct,
      blockerCount: blockerTasks.length,
      expiringMinesSummary,
      teamProgress: teams.map((t) => ({
        id: t.id,
        name: t.name,
        type: t.type,
        progressPct: t.progressPct,
        taskCount: visibleCountByTeam.get(t.id) ?? 0,
      })),
      weeklySchedule: {
        weekStartDate,
        todayKey,
        registeredStaffCount: registeredUserIds.size,
        totalStaffCount: deptStaff.length,
        days: scheduleDays,
      },
      staffWorkload,
      activity7Days,
      kanban,
    };
  }

  async getTaskList(actor: AuthenticatedUser, query: TaskFilterQuery) {
    let scoped = await this.getScopedTasks(actor, {
      ...(query.teamId ? { teamId: query.teamId } : {}),
      ...(query.type ? { type: query.type as any } : {}),
    });

    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      scoped = scoped.filter(
        (t) =>
          t.code.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          (t.docInNo ?? '').toLowerCase().includes(q) ||
          (t.orgName ?? '').toLowerCase().includes(q) ||
          t.owner.fullName.toLowerCase().includes(q) ||
          t.coOwners.some((c) => c.fullName.toLowerCase().includes(q)),
      );
    }

    // Per-member counts & 3-color breakdown (counts both owner & co-owner to match clicking a member!)
    const memberCounts: Record<string, number> = {};
    const memberBreakdown: Record<
      string,
      { overdue: number; dueSoon: number; other: number; total: number }
    > = {};
    const addMemberStat = (
      uid: string,
      visualState: TaskVisualState,
      status: string,
    ) => {
      memberCounts[uid] = (memberCounts[uid] ?? 0) + 1;
      if (!memberBreakdown[uid]) {
        memberBreakdown[uid] = { overdue: 0, dueSoon: 0, other: 0, total: 0 };
      }
      memberBreakdown[uid].total++;
      if (visualState === 'OVERDUE') {
        memberBreakdown[uid].overdue++;
      } else if (visualState === 'DUE_SOON') {
        memberBreakdown[uid].dueSoon++;
      } else if (status !== 'COMPLETED') {
        memberBreakdown[uid].other++;
      }
    };

    for (const t of scoped) {
      const participants = new Set<string>([t.ownerId, ...(t.coOwnerIds ?? [])]);
      for (const uid of participants) {
        addMemberStat(uid, t.visualState, t.status);
      }
    }

    const memberFiltered = query.ownerId
      ? scoped.filter(
          (t) =>
            t.ownerId === query.ownerId || t.coOwnerIds.includes(query.ownerId!),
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
      memberBreakdown,
      total: items.length,
    };
  }

  /**
   * My Tasks view (PRD Section 3.1 & M03):
   * Filters directly in PostgreSQL for actor's owned or co-owned tasks.
   */
  async getMyTasks(actor: AuthenticatedUser) {
    const scoped = await this.getScopedTasks(actor, {
      OR: [{ ownerId: actor.id }, { coOwnerIds: { has: actor.id } }],
    });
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
   * Queries only active owned tasks directly from PostgreSQL.
   */
  async getQuickUpdateList(actor: AuthenticatedUser) {
    const mine = await this.getScopedTasks(actor, {
      ownerId: actor.id,
      status: { in: ['NOT_STARTED', 'IN_PROGRESS'] },
    });

    const priorityOrder: Record<QuickUpdateColor, number> = {
      RED: 0,
      YELLOW: 1,
      GREEN: 2,
    };

    mine.sort((a, b) => {
      const diff =
        priorityOrder[a.quickUpdateColor] - priorityOrder[b.quickUpdateColor];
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

    if (task.status !== 'NOT_STARTED' && task.status !== 'IN_PROGRESS') {
      throw new BadRequestException(
        'Chỉ có thể cập nhật nhanh tiến độ cho nhiệm vụ đang xử lý hoặc chưa bắt đầu (không áp dụng khi tạm dừng, chờ duyệt hoặc đã đóng).',
      );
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
          input.hasBlocker
            ? ` [CÓ VƯỚNG MẮC: ${input.blockerNote ?? 'Chưa nêu chi tiết'}]`
            : ''
        }${input.note ? ` — ${input.note}` : ''}`,
      },
    });

    return {
      ...updated,
      visualState: computeTaskVisualState(
        { status: updated.status as SharedTaskStatus, dueDate: updated.dueDate },
        now,
      ),
      quickUpdateColor: computeQuickUpdateColor(
        updated.lastProgressUpdatedAt,
        now,
      ),
    };
  }

  /**
   * ExcelJS export preserving exact 7 status colors + AutoFilter + Summary sheet (PRD M03),
   * with spreadsheet formula injection sanitization on all text cells.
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
    titleCell.font = {
      name: 'Be Vietnam Pro',
      size: 13,
      bold: true,
      color: { argb: 'FF1E3A8A' },
    };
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
    headerRow.font = {
      name: 'Be Vietnam Pro',
      size: 10,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E40AF' },
    };
    headerRow.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true,
    };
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
        sanitizeExcelCell(t.code),
        sanitizeExcelCell(t.title),
        sanitizeExcelCell(t.type),
        sanitizeExcelCell(t.team?.name ?? 'Nhiệm vụ trực tiếp'),
        sanitizeExcelCell(t.owner.fullName),
        sanitizeExcelCell(t.docInNo ?? t.oneStopCode ?? ''),
        toVietnamDateKey(t.dueDate),
        t.progressPct,
        meta.label,
        sanitizeExcelCell(
          t.hasBlocker
            ? `[Vướng mắc] ${t.blockerNote ?? ''}`
            : (t.tpNote ?? t.ttNote ?? ''),
        ),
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
