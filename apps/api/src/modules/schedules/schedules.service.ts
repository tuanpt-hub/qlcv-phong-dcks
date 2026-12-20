import { BadRequestException, Injectable } from '@nestjs/common';
import { ScheduleSlot } from '@prisma/client';
import {
  ApproveScheduleWeekSchema,
  canDo,
  toVietnamDateKey,
  UpsertScheduleSlotSchema,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

/**
 * Returns Monday (YYYY-MM-DD) for a given date string or current Vietnam date.
 */
export function getMondayDateKey(dateStr?: string): string {
  const key = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? dateStr
    : toVietnamDateKey(new Date());
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMon);
  return dt.toISOString().slice(0, 10);
}

function addUtcDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getWeek(actor: AuthenticatedUser, weekStartQuery?: string) {
    const weekStartKey = getMondayDateKey(weekStartQuery);
    const weekStartDate = new Date(`${weekStartKey}T00:00:00.000Z`);
    const weekEndKey = addUtcDays(weekStartKey, 6);
    const weekEndDate = new Date(`${weekEndKey}T23:59:59.999Z`);

    const [weekMeta, staff, slots, dueTasksInWeek, myActiveTasks] =
      await Promise.all([
        this.prisma.scheduleWeek.findUnique({
          where: { weekStartDate },
          include: {
            approvedBy: { select: { id: true, fullName: true, officialTitle: true } },
          },
        }),
        this.prisma.user.findMany({
          where: { isActive: true, systemRole: { not: 'LDS' } },
          orderBy: [{ systemRole: 'asc' }, { fullName: 'asc' }],
          select: {
            id: true,
            username: true,
            fullName: true,
            officialTitle: true,
            systemRole: true,
            areaSummary: true,
          },
        }),
        this.prisma.schedule.findMany({
          where: { weekStartDate },
          include: {
            task: { select: { id: true, code: true, title: true } },
          },
        }),
        this.prisma.task.findMany({
          where: {
            status: { in: ['NOT_STARTED', 'IN_PROGRESS'] },
            dueDate: {
              gte: new Date(`${addUtcDays(weekStartKey, -1)}T00:00:00.000Z`),
              lte: new Date(`${addUtcDays(weekEndKey, 3)}T23:59:59.999Z`),
            },
          },
          select: { id: true, code: true, title: true, ownerId: true, dueDate: true },
        }),
        this.prisma.task.findMany({
          where: {
            ownerId: actor.id,
            status: { in: ['NOT_STARTED', 'IN_PROGRESS'] },
          },
          orderBy: { dueDate: 'asc' },
          take: 30,
          select: { id: true, code: true, title: true, dueDate: true },
        }),
      ]);

    const days = Array.from({ length: 7 }, (_, i) => ({
      dayOfWeek: i,
      dateKey: addUtcDays(weekStartKey, i),
      label: ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'][i],
      shortLabel: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][i],
    }));

    // Conflict & leave-with-upcoming-deadline warnings (PRD M05)
    const warnings: Array<{
      type: 'LEAVE_WITH_DUE_TASK' | 'MISSING_DECLARATION';
      userId: string;
      userName: string;
      message: string;
    }> = [];

    const staffById = new Map(staff.map((s) => [s.id, s]));
    const slotsByUser = new Map<string, typeof slots>();
    for (const s of slots) {
      const arr = slotsByUser.get(s.userId) ?? [];
      arr.push(s);
      slotsByUser.set(s.userId, arr);
    }

    for (const u of staff) {
      const userSlots = slotsByUser.get(u.id) ?? [];
      const leaveSlots = userSlots.filter((s) => s.type === 'NGHI_PHEP');
      if (leaveSlots.length > 0) {
        const urgentUserTasks = dueTasksInWeek.filter((t) => t.ownerId === u.id);
        if (urgentUserTasks.length > 0) {
          warnings.push({
            type: 'LEAVE_WITH_DUE_TASK',
            userId: u.id,
            userName: u.fullName,
            message: `${u.fullName} đăng ký nghỉ phép trong tuần nhưng có ${urgentUserTasks.length} nhiệm vụ sắp đến hạn (${urgentUserTasks
              .map((t) => t.code)
              .join(', ')}).`,
          });
        }
      }
      if (userSlots.length === 0) {
        warnings.push({
          type: 'MISSING_DECLARATION',
          userId: u.id,
          userName: u.fullName,
          message: `${u.fullName} chưa đăng ký lịch tuần (hoặc chưa khai báo "Không có lịch").`,
        });
      }
    }

    return {
      weekStartDate: weekStartKey,
      weekEndDate: weekEndKey,
      days,
      weekMeta: weekMeta
        ? {
            isApproved: weekMeta.isApproved,
            approvedAt: weekMeta.approvedAt,
            approvedBy: weekMeta.approvedBy,
            onBehalfOfTp: weekMeta.onBehalfOfTp,
          }
        : {
            isApproved: false,
            approvedAt: null,
            approvedBy: null,
            onBehalfOfTp: false,
          },
      staff,
      slots,
      warnings,
      myActiveTasks,
      canApprove: canDo(actor, 'approve_schedule').allowed,
      canEditOwn: canDo(actor, 'edit_own_schedule').allowed,
      deadlineNote: 'Hạn đăng ký lịch tuần: 16h30 Thứ Sáu tuần liền trước (Điều 13.1). Giao ban Phòng: sáng Thứ Hai (Điều 13.2).',
      _staffCount: staffById.size,
    };
  }

  async upsertSlot(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    const parsed = UpsertScheduleSlotSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin lịch công tác không hợp lệ.',
      );
    }

    const input = parsed.data;
    const targetUserId = input.userId ?? actor.id;

    if (targetUserId !== actor.id) {
      // Editing someone else's schedule requires approve_schedule (TP or PP_DEL with schedule permission)
      await assertActionAllowed({
        actor,
        action: 'approve_schedule',
        auditService: this.auditService,
        resourceType: 'schedule',
        resourceId: targetUserId,
        ipAddress,
      });
    } else {
      await assertActionAllowed({
        actor,
        action: 'edit_own_schedule',
        auditService: this.auditService,
        resourceType: 'schedule',
        resourceId: actor.id,
        ipAddress,
      });
    }

    const weekStartKey = getMondayDateKey(input.weekStartDate);
    const weekStartDate = new Date(`${weekStartKey}T00:00:00.000Z`);

    const weekMeta = await this.prisma.scheduleWeek.findUnique({
      where: { weekStartDate },
    });
    const isModifiedAfterApproval = Boolean(weekMeta?.isApproved);

    const content =
      input.type === 'KHONG_CO_LICH'
        ? input.content || 'Không có lịch công tác ngoài cơ quan (làm việc tại Phòng)'
        : input.content;

    if (input.type !== 'KHONG_CO_LICH' && content.length < 2) {
      throw new BadRequestException('Vui lòng nhập nội dung lịch công tác.');
    }

    const saved = await this.prisma.schedule.upsert({
      where: {
        userId_weekStartDate_dayOfWeek_slot: {
          userId: targetUserId,
          weekStartDate,
          dayOfWeek: input.dayOfWeek,
          slot: input.slot as ScheduleSlot,
        },
      },
      update: {
        type: input.type,
        content,
        taskId: input.taskId ?? null,
        isModifiedAfterApproval,
      },
      create: {
        userId: targetUserId,
        weekStartDate,
        dayOfWeek: input.dayOfWeek,
        slot: input.slot as ScheduleSlot,
        type: input.type,
        content,
        taskId: input.taskId ?? null,
        isModifiedAfterApproval,
      },
      include: {
        task: { select: { id: true, code: true, title: true } },
      },
    });

    // Điều 13.1: Notify Trưởng phòng when schedule is edited after weekly approval
    if (isModifiedAfterApproval && actor.systemRole !== 'TP') {
      const tpUsers = await this.prisma.user.findMany({
        where: { systemRole: 'TP', isActive: true },
        select: { id: true },
      });
      for (const tp of tpUsers) {
        await this.prisma.notification.create({
          data: {
            userId: tp.id,
            title: `[MỚI] ${actor.fullName} điều chỉnh lịch tuần ${weekStartKey} sau khi đã duyệt`,
            body: content,
            link: `/schedules?weekStart=${weekStartKey}`,
          },
        });
      }
    }

    return saved;
  }

  async approveWeek(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'approve_schedule',
      auditService: this.auditService,
      resourceType: 'schedule_week',
      ipAddress,
    });

    const parsed = ApproveScheduleWeekSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Ngày đầu tuần không hợp lệ.',
      );
    }

    const weekStartKey = getMondayDateKey(parsed.data.weekStartDate);
    const weekStartDate = new Date(`${weekStartKey}T00:00:00.000Z`);
    const onBehalf = Boolean(actor.systemRole === 'PP' && actor.activeDelegation);

    const week = await this.prisma.scheduleWeek.upsert({
      where: { weekStartDate },
      update: {
        isApproved: true,
        approvedById: actor.id,
        approvedAt: new Date(),
        onBehalfOfTp: onBehalf,
      },
      create: {
        weekStartDate,
        isApproved: true,
        approvedById: actor.id,
        approvedAt: new Date(),
        onBehalfOfTp: onBehalf,
      },
      include: {
        approvedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    // Clear previous MỚI markers once Trưởng phòng approves the revised week
    await this.prisma.schedule.updateMany({
      where: { weekStartDate },
      data: { isModifiedAfterApproval: false },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      onBehalfOfTp: onBehalf,
      action: 'approve_schedule',
      resourceType: 'schedule_week',
      resourceId: weekStartKey,
      outcome: 'ALLOWED',
      reason: `Phê duyệt lịch công tác tuần bắt đầu ${weekStartKey}`,
      ipAddress,
    });

    return week;
  }
}
