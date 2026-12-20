import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  addCalendarDays,
  addWorkingDays,
  calendarDaysDiff,
  canViewTask,
  computeProcedureStepDeadlines,
  computeTaskVisualState,
  countWorkingDaysBetween,
  MoveTthcStepSchema,
  PauseTaskSchema,
  ProcedureStepDef,
  ResumeTaskSchema,
  TaskStatus as SharedTaskStatus,
  toVietnamDateKey,
  UpsertHolidaySchema,
  UpsertProcedureSchema,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TASK_INCLUDE, TASK_LIST_INCLUDE } from '../tasks/tasks.service';

@Injectable()
export class TthcService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async getHolidayKeySet(): Promise<Set<string>> {
    const holidays = await this.prisma.holiday.findMany({
      select: { holidayDate: true },
    });
    return new Set(holidays.map((h) => h.holidayDate.toISOString().slice(0, 10)));
  }

  async listProceduresAndHolidays() {
    const [procedures, holidays] = await Promise.all([
      this.prisma.procedure.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.holiday.findMany({ orderBy: { holidayDate: 'asc' } }),
    ]);
    return {
      procedures,
      holidays: holidays.map((h) => ({
        holidayDate: h.holidayDate.toISOString().slice(0, 10),
        name: h.name,
        year: h.year,
      })),
    };
  }

  async createProcedure(
    actor: AuthenticatedUser,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'procedure',
      ipAddress,
    });

    const parsed = UpsertProcedureSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Cấu hình quy trình TTHC không hợp lệ.',
      );
    }

    const totalWorkingDays = parsed.data.steps.reduce(
      (acc, s) => acc + s.workingDays,
      0,
    );

    return this.prisma.procedure.create({
      data: {
        name: parsed.data.name,
        totalWorkingDays,
        steps: parsed.data.steps as Prisma.InputJsonValue,
        defaultChecklist: parsed.data.defaultChecklist as Prisma.InputJsonValue,
      },
    });
  }

  async updateProcedure(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'procedure',
      resourceId: id,
      ipAddress,
    });

    const parsed = UpsertProcedureSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Cấu hình quy trình TTHC không hợp lệ.',
      );
    }

    const totalWorkingDays = parsed.data.steps.reduce(
      (acc, s) => acc + s.workingDays,
      0,
    );

    return this.prisma.procedure.update({
      where: { id },
      data: {
        name: parsed.data.name,
        totalWorkingDays,
        steps: parsed.data.steps as Prisma.InputJsonValue,
        defaultChecklist: parsed.data.defaultChecklist as Prisma.InputJsonValue,
      },
    });
  }

  async upsertHoliday(
    actor: AuthenticatedUser,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'holiday',
      ipAddress,
    });

    const parsed = UpsertHolidaySchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Ngày nghỉ lễ không hợp lệ.',
      );
    }

    const dt = new Date(`${parsed.data.holidayDate}T00:00:00.000Z`);
    const year = Number(parsed.data.holidayDate.slice(0, 4));

    return this.prisma.holiday.upsert({
      where: { holidayDate: dt },
      update: { name: parsed.data.name, year },
      create: { holidayDate: dt, name: parsed.data.name, year },
    });
  }

  async deleteHoliday(
    actor: AuthenticatedUser,
    dateKey: string,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'holiday',
      resourceId: dateKey,
      ipAddress,
    });

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      throw new BadRequestException('Định dạng ngày lễ phải là YYYY-MM-DD.');
    }

    const target = new Date(`${dateKey}T00:00:00.000Z`);
    const existing = await this.prisma.holiday.findUnique({
      where: { holidayDate: target },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy ngày nghỉ lễ cần xóa.');
    }

    await this.prisma.holiday.delete({
      where: { holidayDate: target },
    });
    return { deleted: true };
  }

  /**
   * Role-scoped TTHC Kanban board with computed per-step working-day deadlines,
   * Điều 10.1 2-calendar-day completeness check alerts, and >30-day pause warnings.
   */
  async getBoard(actor: AuthenticatedUser, procedureId?: string) {
    const [holidayKeys, procedures, tasks] = await Promise.all([
      this.getHolidayKeySet(),
      this.prisma.procedure.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.task.findMany({
        where: {
          type: 'TTHC',
          status: { not: 'CANCELED' },
          ...(procedureId ? { procedureId } : {}),
        },
        orderBy: [{ dueDate: 'asc' }, { seqNo: 'desc' }],
        include: {
          ...TASK_LIST_INCLUDE,
          procedure: {
            select: { id: true, name: true, totalWorkingDays: true, steps: true },
          },
          pauses: { orderBy: { startedAt: 'desc' } },
        },
      }),
    ]);

    const now = new Date();
    const visible = tasks
      .filter((t) => canViewTask(actor, t))
      .map((t) => {
        const steps = (
          Array.isArray(t.procedure?.steps) ? t.procedure!.steps : []
        ) as unknown as ProcedureStepDef[];

        const totalPausedWorkingDays = t.pauses.reduce(
          (acc, p) => acc + (p.pausedDaysApplied ?? 0),
          0,
        );
        const activePause = t.pauses.find((p) => !p.resumedAt) ?? null;
        const activePauseCalendarDays = activePause
          ? Math.max(0, calendarDaysDiff(now, activePause.startedAt))
          : 0;
        const activePauseWorkingDays = activePause
          ? countWorkingDaysBetween(activePause.startedAt, now, holidayKeys)
          : 0;

        const computedSteps = computeProcedureStepDeadlines(
          t.startDate,
          steps,
          holidayKeys,
          totalPausedWorkingDays,
        );

        // Điều 10.1: Completeness check within 02 calendar days from receipt (step 0)
        const daysSinceStart = Math.max(0, calendarDaysDiff(now, t.startDate));
        const isCompletenessCheckAlert =
          t.currentStepIndex === 0 &&
          (t.status === 'NOT_STARTED' || t.status === 'IN_PROGRESS') &&
          daysSinceStart >= 2;

        return {
          ...t,
          visualState: computeTaskVisualState(
            { status: t.status as SharedTaskStatus, dueDate: t.dueDate },
            now,
          ),
          computedSteps,
          activePause,
          activePauseCalendarDays,
          activePauseWorkingDays,
          isOver30DaysPauseWarning: activePauseCalendarDays > 30,
          isCompletenessCheckAlert,
        };
      });

    return {
      procedures,
      items: visible,
      summary: {
        total: visible.length,
        paused: visible.filter((i) => i.status === 'PAUSED').length,
        completenessAlerts: visible.filter((i) => i.isCompletenessCheckAlert).length,
        over30DaysPaused: visible.filter((i) => i.isOver30DaysPauseWarning).length,
      },
    };
  }

  async moveStep(
    actor: AuthenticatedUser,
    taskId: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = MoveTthcStepSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException('Chỉ số bước TTHC không hợp lệ.');
    }

    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: TASK_INCLUDE,
    });
    if (!task) throw new NotFoundException('Không tìm thấy hồ sơ TTHC.');

    if (task.type !== 'TTHC') {
      throw new BadRequestException('Chỉ hồ sơ thuộc loại TTHC mới được chuyển bước quy trình.');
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
        'Chỉ có thể chuyển bước khi hồ sơ TTHC đang xử lý hoặc chưa bắt đầu.',
      );
    }

    const steps = (
      Array.isArray(task.procedure?.steps) ? task.procedure!.steps : []
    ) as unknown as ProcedureStepDef[];

    if (steps.length > 0 && parsed.data.stepIndex >= steps.length) {
      throw new BadRequestException(
        `Bước vượt quá số bước của quy trình (tối đa ${steps.length} bước).`,
      );
    }

    const stepName =
      steps[parsed.data.stepIndex]?.name ?? `Bước ${parsed.data.stepIndex + 1}`;
    const proportionalPct =
      steps.length > 0
        ? Math.min(95, Math.round(((parsed.data.stepIndex + 1) / steps.length) * 90))
        : task.progressPct;

    const now = new Date();
    const updated = await this.prisma.task.update({
      where: { id: task.id },
      data: {
        currentStepIndex: parsed.data.stepIndex,
        status: task.status === 'NOT_STARTED' ? 'IN_PROGRESS' : task.status,
        progressPct: Math.max(task.progressPct, proportionalPct),
        lastProgressUpdatedAt: now,
      },
      include: TASK_INCLUDE,
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: task.id,
        actorId: actor.id,
        logType: 'PROGRESS',
        content: `Chuyển hồ sơ TTHC sang Bước ${parsed.data.stepIndex + 1}: ${stepName}.${
          parsed.data.note ? ` Ghi chú: ${parsed.data.note}` : ''
        }`,
      },
    });

    return updated;
  }

  /**
   * Pause Clock (M07 & PRD Section 4.2): requires docNo + reason.
   */
  async pauseTask(
    actor: AuthenticatedUser,
    taskId: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = PauseTaskSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Bắt buộc nhập số văn bản và lý do tạm dừng.',
      );
    }

    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: TASK_INCLUDE,
    });
    if (!task) throw new NotFoundException('Không tìm thấy nhiệm vụ.');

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

    if (task.status !== 'IN_PROGRESS' && task.status !== 'NOT_STARTED') {
      throw new BadRequestException(
        'Chỉ có thể tạm dừng đồng hồ đối với nhiệm vụ đang xử lý hoặc chưa bắt đầu.',
      );
    }

    const now = new Date();
    const startedAt = parsed.data.startedAt
      ? new Date(parsed.data.startedAt)
      : now;
    if (Number.isNaN(startedAt.getTime())) {
      throw new BadRequestException('Thời điểm bắt đầu tạm dừng không hợp lệ.');
    }
    if (calendarDaysDiff(startedAt, task.startDate) < 0) {
      throw new BadRequestException(
        'Thời điểm tạm dừng không được trước ngày bắt đầu nhiệm vụ.',
      );
    }
    if (actor.systemRole !== 'TP' && calendarDaysDiff(startedAt, now) < 0) {
      throw new BadRequestException(
        'Không được tự ghi lùi ngày tạm dừng về trước ngày hiện tại.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.task.updateMany({
        where: { id: task.id, status: { in: ['NOT_STARTED', 'IN_PROGRESS'] } },
        data: { status: 'PAUSED' },
      });
      if (transitioned.count === 0) {
        throw new BadRequestException(
          'Nhiệm vụ đã được tạm dừng hoặc thay đổi trạng thái trước đó.',
        );
      }

      await tx.taskPause.create({
        data: {
          taskId: task.id,
          startedAt,
          docNo: parsed.data.docNo,
          reason: parsed.data.reason,
          createdById: actor.id,
        },
      });

      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          logType: 'STATUS',
          content: `Tạm dừng đồng hồ theo VB [${parsed.data.docNo}]: ${parsed.data.reason}`,
        },
      });

      return tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: {
          ...TASK_INCLUDE,
          pauses: { orderBy: { startedAt: 'desc' } },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'pause_task',
      resourceType: 'task',
      resourceId: task.id,
      outcome: 'ALLOWED',
      reason: `Tạm dừng đồng hồ (VB ${parsed.data.docNo}): ${parsed.data.reason}`,
      ipAddress,
    });

    return updated;
  }

  /**
   * Resume Clock (M07 / TC-CLOCK-01):
   * - TTHC: counts exact working days (excluding Sat, Sun & holidays) and pushes dueDate forward by N working days.
   * - Non-TTHC: counts calendar days and pushes dueDate forward by N calendar days.
   */
  async resumeTask(
    actor: AuthenticatedUser,
    taskId: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = ResumeTaskSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw new BadRequestException('Dữ liệu tiếp tục đồng hồ không hợp lệ.');
    }

    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        ...TASK_INCLUDE,
        pauses: { orderBy: { startedAt: 'desc' } },
      },
    });
    if (!task) throw new NotFoundException('Không tìm thấy nhiệm vụ.');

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

    if (task.status !== 'PAUSED') {
      throw new BadRequestException('Nhiệm vụ hiện không ở trạng thái Tạm dừng.');
    }

    const openPause = task.pauses.find((p) => !p.resumedAt);
    const resumedAt = parsed.data.resumedAt
      ? new Date(parsed.data.resumedAt)
      : new Date();
    if (Number.isNaN(resumedAt.getTime())) {
      throw new BadRequestException('Thời điểm tiếp tục xử lý không hợp lệ.');
    }
    if (openPause) {
      if (resumedAt.getTime() < openPause.startedAt.getTime()) {
        throw new BadRequestException(
          'Thời điểm tiếp tục không được trước thời điểm bắt đầu tạm dừng.',
        );
      }
      if (calendarDaysDiff(resumedAt, openPause.startedAt) > 365) {
        throw new BadRequestException(
          'Khoảng thời gian tạm dừng không hợp lệ (vượt quá 365 ngày).',
        );
      }
    }

    const holidayKeys = await this.getHolidayKeySet();

    let pausedDaysApplied = 0;
    let nextDueDate = task.dueDate;

    if (openPause) {
      if (task.type === 'TTHC') {
        pausedDaysApplied = countWorkingDaysBetween(
          openPause.startedAt,
          resumedAt,
          holidayKeys,
        );
        if (pausedDaysApplied > 0) {
          nextDueDate = addWorkingDays(task.dueDate, pausedDaysApplied, holidayKeys);
        }
      } else {
        pausedDaysApplied = Math.max(
          0,
          calendarDaysDiff(resumedAt, openPause.startedAt),
        );
        if (pausedDaysApplied > 0) {
          nextDueDate = addCalendarDays(task.dueDate, pausedDaysApplied);
        }
      }
    }

    const oldDueKey = toVietnamDateKey(task.dueDate);
    const newDueKey = toVietnamDateKey(nextDueDate);

    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.task.updateMany({
        where: { id: task.id, status: 'PAUSED' },
        data: {
          status: 'IN_PROGRESS',
          dueDate: nextDueDate,
          lastProgressUpdatedAt: new Date(),
        },
      });
      if (transitioned.count === 0) {
        throw new BadRequestException('Nhiệm vụ đã được tiếp tục trước đó.');
      }

      if (openPause) {
        await tx.taskPause.update({
          where: { id: openPause.id },
          data: {
            resumedAt,
            pausedDaysApplied,
          },
        });
      }

      const unit = task.type === 'TTHC' ? 'ngày làm việc' : 'ngày lịch';
      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          logType: 'STATUS',
          content: `Tiếp tục xử lý sau tạm dừng (${pausedDaysApplied} ${unit}). Hạn hoàn thành tự động lùi từ ${oldDueKey} → ${newDueKey}.${
            parsed.data.note ? ` Ghi chú: ${parsed.data.note}` : ''
          }`,
        },
      });

      return tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: {
          ...TASK_INCLUDE,
          pauses: { orderBy: { startedAt: 'desc' } },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'resume_task',
      resourceType: 'task',
      resourceId: task.id,
      outcome: 'ALLOWED',
      reason: `Tiếp tục đồng hồ (+${pausedDaysApplied} ${task.type === 'TTHC' ? 'ngày làm việc' : 'ngày lịch'}: ${oldDueKey} → ${newDueKey})`,
      ipAddress,
    });

    return {
      ...updated,
      pausedDaysApplied,
      previousDueDate: oldDueKey,
      newDueDate: newDueKey,
    };
  }
}
