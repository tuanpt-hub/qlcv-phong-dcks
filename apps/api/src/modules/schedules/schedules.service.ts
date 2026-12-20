import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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

/**
 * Converts a schedule entry's startTime (HH:MM) or AM/PM slot into minutes from 00:00
 * so earlier events consistently appear above later events.
 */
export function scheduleStartMinutes(
  startTime: string | null | undefined,
  slot: 'AM' | 'PM',
): number {
  if (startTime && /^\d{2}:\d{2}$/.test(startTime)) {
    const [h, m] = startTime.split(':').map(Number);
    return h * 60 + m;
  }
  return slot === 'AM' ? 8 * 60 : 14 * 60;
}

const ROLE_DISPLAY_ORDER: Record<string, number> = {
  TP: 0,
  PP: 1,
  CV: 2,
};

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
    const todayDateKey = toVietnamDateKey(new Date());
    const weekStartKey = getMondayDateKey(weekStartQuery);
    const weekStartDate = new Date(`${weekStartKey}T00:00:00.000Z`);
    const weekEndKey = addUtcDays(weekStartKey, 6);

    const [weekMeta, rawStaff, rawSlots, dueTasksInWeek, myActiveTasks] =
      await Promise.all([
        this.prisma.scheduleWeek.findUnique({
          where: { weekStartDate },
          include: {
            approvedBy: { select: { id: true, fullName: true, officialTitle: true } },
          },
        }),
        this.prisma.user.findMany({
          where: { isActive: true, systemRole: { in: ['TP', 'PP', 'CV'] } },
          orderBy: [{ fullName: 'asc' }],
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

    // Order staff by official hierarchy: Trưởng phòng -> Phó Trưởng phòng -> Chuyên viên
    const staff = [...rawStaff].sort((a, b) => {
      const ra = ROLE_DISPLAY_ORDER[a.systemRole] ?? 9;
      const rb = ROLE_DISPLAY_ORDER[b.systemRole] ?? 9;
      if (ra !== rb) return ra - rb;
      return a.fullName.localeCompare(b.fullName, 'vi');
    });

    // Sort all schedule entries chronologically (earlier startTime above later startTime)
    const slots = [...rawSlots].sort((a, b) => {
      if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
      const ma = scheduleStartMinutes(a.startTime, a.slot);
      const mb = scheduleStartMinutes(b.startTime, b.slot);
      if (ma !== mb) return ma - mb;
      return a.updatedAt.getTime() - b.updatedAt.getTime();
    });

    const days = Array.from({ length: 7 }, (_, i) => ({
      dayOfWeek: i,
      dateKey: addUtcDays(weekStartKey, i),
      label: ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'][i],
      fullLabel: ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'][i],
      shortLabel: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][i],
    }));

    // Conflict & leave-with-upcoming-deadline warnings (PRD M05)
    const warnings: Array<{
      type: 'LEAVE_WITH_DUE_TASK' | 'MISSING_DECLARATION';
      userId: string;
      userName: string;
      message: string;
    }> = [];

    const canSeeAllTaskCodes =
      actor.systemRole === 'TP' ||
      actor.systemRole === 'PP' ||
      actor.systemRole === 'LDS' ||
      actor.systemRole === 'ADMIN';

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
          const codeHint =
            canSeeAllTaskCodes || u.id === actor.id
              ? ` (${urgentUserTasks.map((t) => t.code).join(', ')})`
              : '';
          warnings.push({
            type: 'LEAVE_WITH_DUE_TASK',
            userId: u.id,
            userName: u.fullName,
            message: `${u.fullName} đăng ký nghỉ phép trong tuần nhưng có ${urgentUserTasks.length} nhiệm vụ sắp đến hạn${codeHint}.`,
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
      todayDateKey,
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
      deadlineNote:
        'Hạn lập lịch tuần sau: 16h30 Thứ Sáu (Điều 13.1) · Giao ban sáng Thứ Hai (Điều 13.2) · Sửa sau duyệt gắn nhãn "MỚI" & báo TP',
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

    const normalizedStartTime =
      input.startTime && input.startTime.trim().length === 5
        ? input.startTime.trim()
        : null;

    // Keep AM/PM slot consistent with explicit startTime when provided
    let derivedSlot: ScheduleSlot;
    if (normalizedStartTime) {
      const hour = Number(normalizedStartTime.slice(0, 2));
      derivedSlot = hour < 12 ? 'AM' : 'PM';
    } else {
      derivedSlot = (input.slot ?? 'AM') as ScheduleSlot;
    }

    const content =
      input.type === 'KHONG_CO_LICH'
        ? input.content || 'Không có lịch công tác ngoài cơ quan (làm việc tại Phòng)'
        : input.content;

    if (input.type !== 'KHONG_CO_LICH' && content.length < 2) {
      throw new BadRequestException('Vui lòng nhập nội dung lịch công tác.');
    }

    let saved;
    if (input.id) {
      const existing = await this.prisma.schedule.findUnique({
        where: { id: input.id },
      });
      if (!existing) {
        throw new NotFoundException('Không tìm thấy mục lịch công tác cần chỉnh sửa.');
      }
      if (existing.userId !== actor.id) {
        await assertActionAllowed({
          actor,
          action: 'approve_schedule',
          auditService: this.auditService,
          resourceType: 'schedule',
          resourceId: existing.id,
          ipAddress,
        });
      }
      saved = await this.prisma.schedule.update({
        where: { id: existing.id },
        data: {
          userId: targetUserId,
          weekStartDate,
          dayOfWeek: input.dayOfWeek,
          slot: derivedSlot,
          startTime: normalizedStartTime,
          type: input.type,
          content,
          taskId: input.taskId ?? null,
          isModifiedAfterApproval,
        },
        include: {
          task: { select: { id: true, code: true, title: true } },
        },
      });
    } else if (input.createNew) {
      saved = await this.prisma.schedule.create({
        data: {
          userId: targetUserId,
          weekStartDate,
          dayOfWeek: input.dayOfWeek,
          slot: derivedSlot,
          startTime: normalizedStartTime,
          type: input.type,
          content,
          taskId: input.taskId ?? null,
          isModifiedAfterApproval,
        },
        include: {
          task: { select: { id: true, code: true, title: true } },
        },
      });
    } else {
      // Backward-compatible upsert by (userId, weekStartDate, dayOfWeek, slot, startTime)
      const existing = await this.prisma.schedule.findFirst({
        where: {
          userId: targetUserId,
          weekStartDate,
          dayOfWeek: input.dayOfWeek,
          slot: derivedSlot,
          ...(normalizedStartTime ? { startTime: normalizedStartTime } : {}),
        },
      });
      if (existing) {
        saved = await this.prisma.schedule.update({
          where: { id: existing.id },
          data: {
            startTime: normalizedStartTime,
            type: input.type,
            content,
            taskId: input.taskId ?? null,
            isModifiedAfterApproval,
          },
          include: {
            task: { select: { id: true, code: true, title: true } },
          },
        });
      } else {
        saved = await this.prisma.schedule.create({
          data: {
            userId: targetUserId,
            weekStartDate,
            dayOfWeek: input.dayOfWeek,
            slot: derivedSlot,
            startTime: normalizedStartTime,
            type: input.type,
            content,
            taskId: input.taskId ?? null,
            isModifiedAfterApproval,
          },
          include: {
            task: { select: { id: true, code: true, title: true } },
          },
        });
      }
    }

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
            body: normalizedStartTime ? `[${normalizedStartTime}] ${content}` : content,
            link: `/schedules?weekStart=${weekStartKey}`,
          },
        });
      }
    }

    return saved;
  }

  async deleteSlot(actor: AuthenticatedUser, id: string, ipAddress?: string) {
    const existing = await this.prisma.schedule.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy mục lịch công tác cần xóa.');
    }

    if (existing.userId !== actor.id) {
      await assertActionAllowed({
        actor,
        action: 'approve_schedule',
        auditService: this.auditService,
        resourceType: 'schedule',
        resourceId: existing.id,
        ipAddress,
      });
    } else {
      await assertActionAllowed({
        actor,
        action: 'edit_own_schedule',
        auditService: this.auditService,
        resourceType: 'schedule',
        resourceId: existing.id,
        ipAddress,
      });
    }

    await this.prisma.schedule.delete({ where: { id: existing.id } });

    const weekMeta = await this.prisma.scheduleWeek.findUnique({
      where: { weekStartDate: existing.weekStartDate },
    });
    if (weekMeta?.isApproved && actor.systemRole !== 'TP') {
      const weekStartKey = existing.weekStartDate.toISOString().slice(0, 10);
      const tpUsers = await this.prisma.user.findMany({
        where: { systemRole: 'TP', isActive: true },
        select: { id: true },
      });
      if (tpUsers.length > 0) {
        await this.prisma.notification.createMany({
          data: tpUsers.map((tp) => ({
            userId: tp.id,
            title: `[MỚI] ${actor.fullName} xóa mục lịch tuần ${weekStartKey} sau khi đã duyệt`,
            body: existing.content,
            link: `/schedules?weekStart=${weekStartKey}`,
          })),
        });
      }
    }

    return { deleted: true, id: existing.id };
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
