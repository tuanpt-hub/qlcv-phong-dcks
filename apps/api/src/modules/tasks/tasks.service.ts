import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TaskSource, TaskStatus } from '@prisma/client';
import {
  ApproveTpSchema,
  ApproveTtSchema,
  calendarDaysDiff,
  CancelTaskSchema,
  canDo,
  canViewTask,
  ChecklistItem,
  computeQuickUpdateColor,
  computeTaskVisualState,
  CreateLogSchema,
  CreateTaskSchema,
  ReportCompleteSchema,
  resolveReportTargetStatus,
  ReturnTaskSchema,
  SystemRole,
  TaskStatus as SharedTaskStatus,
  UpdateTaskExecutionSchema,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export const TASK_LIST_INCLUDE = {
  owner: {
    select: {
      id: true,
      username: true,
      fullName: true,
      officialTitle: true,
      systemRole: true,
    },
  },
  team: {
    select: {
      id: true,
      name: true,
      leaderId: true,
    },
  },
} as const;

export const TASK_INCLUDE = {
  owner: {
    select: {
      id: true,
      username: true,
      fullName: true,
      officialTitle: true,
      systemRole: true,
    },
  },
  team: {
    select: {
      id: true,
      name: true,
      leaderId: true,
      leader: {
        select: {
          id: true,
          fullName: true,
          systemRole: true,
        },
      },
      members: { select: { userId: true } },
    },
  },
  procedure: {
    select: { id: true, name: true, totalWorkingDays: true, steps: true },
  },
  subTasks: {
    select: { id: true, code: true, title: true, status: true, ownerId: true },
  },
  resultDocs: { orderBy: { createdAt: 'desc' as const } },
  logs: {
    orderBy: { createdAt: 'desc' as const },
    take: 50,
    include: {
      actor: {
        select: { id: true, fullName: true, officialTitle: true, systemRole: true },
      },
    },
  },
} as const;

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async enrichTask<
    T extends {
      status: TaskStatus;
      dueDate: Date;
      lastProgressUpdatedAt: Date | null;
      coOwnerIds?: string[];
    },
  >(task: T) {
    const now = new Date();
    const visualState = computeTaskVisualState(
      { status: task.status as SharedTaskStatus, dueDate: task.dueDate },
      now,
    );
    const quickUpdateColor = computeQuickUpdateColor(
      task.lastProgressUpdatedAt,
      now,
    );
    const coOwnerIds = task.coOwnerIds ?? [];
    let coOwners: Array<{ id: string; fullName: string; officialTitle: string }> = [];
    if (coOwnerIds.length > 0) {
      const users = await this.prisma.user.findMany({
        where: { id: { in: coOwnerIds } },
        select: { id: true, fullName: true, officialTitle: true },
      });
      const byId = new Map(users.map((u) => [u.id, u]));
      coOwners = coOwnerIds
        .map((uid) => byId.get(uid))
        .filter((u): u is { id: string; fullName: string; officialTitle: string } => Boolean(u));
    }
    return {
      ...task,
      coOwners,
      visualState,
      quickUpdateColor,
    };
  }

  private async getTaskOrThrow(id: string) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: TASK_INCLUDE,
    });
    if (!task) {
      throw new NotFoundException('Không tìm thấy nhiệm vụ.');
    }
    return task;
  }

  private ensureTaskVisible(
    actor: AuthenticatedUser,
    task: {
      ownerId: string;
      coOwnerIds: string[];
      watcherIds: string[];
      teamId: string | null;
    },
  ) {
    if (!canViewTask(actor, task)) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Bạn không thuộc phạm vi được phép xem nhiệm vụ này theo Quy chế làm việc.',
        regulationRef: 'Mục 3.1 PRD / Quy chế làm việc',
      });
    }
  }

  async findOne(actor: AuthenticatedUser, id: string) {
    const task = await this.getTaskOrThrow(id);
    this.ensureTaskVisible(actor, task);
    return this.enrichTask(task);
  }

  async create(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    const parsed = CreateTaskSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Dữ liệu tạo nhiệm vụ không hợp lệ.',
      );
    }
    const input = parsed.data;

    let teamMemberIds: string[] = [];
    let teamLeaderId: string | null = null;
    if (input.teamId) {
      const team = await this.prisma.team.findUnique({
        where: { id: input.teamId },
        include: { members: { select: { userId: true } } },
      });
      if (!team) {
        throw new BadRequestException('Tổ công tác không tồn tại.');
      }
      teamLeaderId = team.leaderId;
      teamMemberIds = team.members.map((m) => m.userId);
    }

    const canAssignRoom =
      actor.systemRole === 'TP' ||
      (actor.systemRole === 'PP' && Boolean(actor.activeDelegation?.permissions.assign));
    const isSelf =
      Boolean(input.isSelfCreated) ||
      (input.ownerId === actor.id && !canAssignRoom && !(input.teamId && actor.ledTeamIds.includes(input.teamId)));

    let source: TaskSource = 'TP_ASSIGN';

    if (isSelf) {
      await assertActionAllowed({
        actor,
        action: 'self_create_task',
        ctx: { targetAssigneeId: input.ownerId },
        auditService: this.auditService,
        resourceType: 'task',
        ipAddress,
      });
      source = 'SELF';
    } else if (input.teamId && actor.ledTeamIds.includes(input.teamId) && !canAssignRoom) {
      await assertActionAllowed({
        actor,
        action: 'assign_in_team',
        ctx: {
          teamId: input.teamId,
          teamLeaderId,
          teamMemberIds,
          targetAssigneeId: input.ownerId,
        },
        auditService: this.auditService,
        resourceType: 'task',
        ipAddress,
      });
      source = 'TT_ASSIGN';
    } else {
      await assertActionAllowed({
        actor,
        action: 'assign_any',
        ctx: { targetAssigneeId: input.ownerId, teamId: input.teamId ?? null },
        auditService: this.auditService,
        resourceType: 'task',
        ipAddress,
      });
      source = 'TP_ASSIGN';
    }

    const startDate = input.startDate ? new Date(input.startDate) : new Date();
    // Điều 10.2: Tasks without an explicit deadline default to +7 calendar days
    const dueDate = input.dueDate
      ? new Date(input.dueDate)
      : new Date(startDate.getTime() + 7 * 86_400_000);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(dueDate.getTime())) {
      throw new BadRequestException('Ngày bắt đầu hoặc hạn hoàn thành không hợp lệ.');
    }
    if (calendarDaysDiff(dueDate, startDate) < 0) {
      throw new BadRequestException('Hạn hoàn thành không được trước ngày bắt đầu.');
    }

    // Verify owner is an active operational staff member (TP / PP / CV)
    const ownerUser = await this.prisma.user.findUnique({
      where: { id: input.ownerId },
      select: { id: true, isActive: true, systemRole: true },
    });
    if (!ownerUser || !ownerUser.isActive) {
      throw new BadRequestException('Người chủ trì được chọn không tồn tại hoặc đã bị khóa.');
    }
    if (ownerUser.systemRole === 'LDS' || ownerUser.systemRole === 'ADMIN') {
      throw new BadRequestException(
        'Không thể giao chủ trì nhiệm vụ chuyên môn cho tài khoản Lãnh đạo Sở hoặc Quản trị CNTT.',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const seqResult = await tx.$queryRaw<Array<{ next_seq: bigint }>>`
        SELECT nextval(pg_get_serial_sequence('tasks', 'seq_no')) AS next_seq
      `;
      const seqNo = Number(seqResult[0].next_seq);
      const code = `NV-${String(seqNo).padStart(4, '0')}`;

      const sanitizedCoOwnerIds = [...new Set(input.coOwnerIds ?? [])].filter(
        (uid) => uid !== input.ownerId,
      );

      const task = await tx.task.create({
        data: {
          seqNo,
          code,
          title: input.title,
          type: input.type,
          source,
          priority: input.priority,
          parentTaskId: input.parentTaskId ?? null,
          docInNo: input.docInNo ?? null,
          oneStopCode: input.oneStopCode ?? null,
          orgName: input.orgName ?? null,
          mineId: input.mineId ?? null,
          procedureId: input.procedureId ?? null,
          ownerId: input.ownerId,
          createdById: actor.id,
          coOwnerIds: sanitizedCoOwnerIds,
          watcherIds: input.watcherIds,
          teamId: input.teamId ?? null,
          startDate,
          dueDate,
          status: 'NOT_STARTED',
          progressPct: 0,
          checklist: input.checklist as Prisma.InputJsonValue,
        },
        include: TASK_INCLUDE,
      });

      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          onBehalfOfTp: Boolean(actor.activeDelegation && source === 'TP_ASSIGN'),
          logType: 'ASSIGN',
          content:
            source === 'SELF'
              ? `${actor.fullName} tự tạo nhiệm vụ phát sinh (${code}) và báo cáo Trưởng phòng theo Điều 9.3.`
              : source === 'TT_ASSIGN'
                ? `Tổ trưởng ${actor.fullName} giao nhiệm vụ trong Tổ (${code}) và báo cáo Trưởng phòng theo Điều 7.2.`
                : `${actor.fullName} giao nhiệm vụ ${code}.`,
        },
      });

      return task;
    });

    // Notify primary owner & assigned co-owners in-app
    const notificationsToCreate: Array<{
      userId: string;
      title: string;
      body: string;
      link: string;
    }> = [];
    if (created.ownerId !== actor.id) {
      notificationsToCreate.push({
        userId: created.ownerId,
        title: `Bạn được giao chủ trì nhiệm vụ ${created.code}`,
        body: `${created.title} (Người giao: ${actor.fullName})`,
        link: '/my-tasks',
      });
    }
    for (const coId of created.coOwnerIds) {
      if (coId === actor.id) continue;
      notificationsToCreate.push({
        userId: coId,
        title: `Bạn được giao phối hợp nhiệm vụ ${created.code}`,
        body: `${created.title} (Chủ trì: ${created.owner.fullName})`,
        link: '/my-tasks',
      });
    }
    if (notificationsToCreate.length > 0) {
      await this.prisma.notification.createMany({ data: notificationsToCreate });
    }

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      onBehalfOfTp: Boolean(actor.activeDelegation && source === 'TP_ASSIGN'),
      action: source === 'SELF' ? 'self_create_task' : source === 'TT_ASSIGN' ? 'assign_in_team' : 'assign_any',
      resourceType: 'task',
      resourceId: created.id,
      outcome: 'ALLOWED',
      reason: `Tạo nhiệm vụ ${created.code}`,
      ipAddress,
    });

    return this.enrichTask(created);
  }

  async updateExecution(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = UpdateTaskExecutionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật không hợp lệ.',
      );
    }
    const input = parsed.data;
    const task = await this.getTaskOrThrow(id);

    if (task.status === 'COMPLETED' || task.status === 'CANCELED') {
      throw new BadRequestException(
        'Nhiệm vụ đã hoàn thành hoặc đã hủy nên đã bị khóa chỉnh sửa (Điều 12.3).',
      );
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

    const isRoomCoordinator = canDo(actor, 'assign_any').allowed;
    const isTaskTeamLeader = Boolean(
      task.teamId &&
        (actor.ledTeamIds.includes(task.teamId) ||
          task.team?.leaderId === actor.id),
    );

    // Changing teamId requires room-wide assign_any authority (prevents CV stripping teamId to bypass WAIT_TT)
    if (input.teamId !== undefined && input.teamId !== task.teamId) {
      await assertActionAllowed({
        actor,
        action: 'assign_any',
        ctx: { teamId: input.teamId ?? null },
        auditService: this.auditService,
        resourceType: 'task',
        resourceId: task.id,
        ipAddress,
      });
    }

    // Changing title / priority / dueDate is restricted to TP, PP_DEL(assign), TT of that team, or owner of SELF tasks
    const isModifyingMetadata =
      (input.title !== undefined && input.title !== task.title) ||
      (input.priority !== undefined && input.priority !== task.priority) ||
      (input.dueDate !== undefined &&
        new Date(input.dueDate).getTime() !== task.dueDate.getTime());

    if (isModifyingMetadata) {
      const canModifyMetadata =
        isRoomCoordinator ||
        isTaskTeamLeader ||
        (task.source === 'SELF' && task.ownerId === actor.id);
      if (!canModifyMetadata) {
        await this.auditService.log({
          actorId: actor.id,
          actorRole: actor.effectiveRole,
          action: 'edit_task_metadata',
          resourceType: 'task',
          resourceId: task.id,
          outcome: 'DENIED',
          reason:
            'Chuyên viên không được tự sửa tên, độ ưu tiên hoặc lùi hạn hoàn thành của nhiệm vụ được giao (Điều 5.1, Điều 8.1).',
          ipAddress,
        });
        throw new ForbiddenException({
          statusCode: 403,
          message:
            'Chỉ Trưởng phòng, Phó TP được ủy quyền hoặc Tổ trưởng phụ trách mới được điều chỉnh tên, mức độ ưu tiên hoặc hạn hoàn thành của nhiệm vụ được giao.',
          regulationRef: 'Điều 5.1, Điều 7.2, Điều 8.1 Quy chế làm việc',
        });
      }
      if (input.dueDate !== undefined) {
        const parsedDue = new Date(input.dueDate);
        if (Number.isNaN(parsedDue.getTime())) {
          throw new BadRequestException('Hạn hoàn thành mới không hợp lệ.');
        }
        if (calendarDaysDiff(parsedDue, task.startDate) < 0) {
          throw new BadRequestException('Hạn hoàn thành không được trước ngày bắt đầu.');
        }
      }
    }

    // Reassignment requires assign_any or assign_in_team
    if (input.ownerId && input.ownerId !== task.ownerId) {
      const targetTeamId = input.teamId !== undefined ? input.teamId : task.teamId;
      if (targetTeamId && actor.ledTeamIds.includes(targetTeamId) && !isRoomCoordinator) {
        await assertActionAllowed({
          actor,
          action: 'assign_in_team',
          ctx: {
            teamId: targetTeamId,
            teamLeaderId: task.team?.leaderId ?? null,
            teamMemberIds: task.team?.members.map((m) => m.userId) ?? [],
            targetAssigneeId: input.ownerId,
          },
          auditService: this.auditService,
          resourceType: 'task',
          resourceId: task.id,
          ipAddress,
        });
      } else {
        await assertActionAllowed({
          actor,
          action: 'assign_any',
          ctx: { targetAssigneeId: input.ownerId },
          auditService: this.auditService,
          resourceType: 'task',
          resourceId: task.id,
          ipAddress,
        });
      }
    }

    const nextOwnerId = input.ownerId ?? task.ownerId;
    const sanitizedCoOwnerIds =
      input.coOwnerIds !== undefined
        ? [...new Set(input.coOwnerIds)].filter((uid) => uid !== nextOwnerId)
        : undefined;

    if (sanitizedCoOwnerIds !== undefined) {
      const canManageCoOwners =
        isRoomCoordinator || isTaskTeamLeader || task.ownerId === actor.id;
      if (!canManageCoOwners) {
        throw new ForbiddenException(
          'Chỉ Lãnh đạo phòng, Tổ trưởng phụ trách hoặc Người chủ trì mới được điều chỉnh danh sách người phối hợp.',
        );
      }
    }

    const now = new Date();
    const shouldMoveInProgress =
      task.status === 'NOT_STARTED' &&
      (input.progressPct !== undefined || input.checklist !== undefined || input.note !== undefined);

    const updated = await this.prisma.task.update({
      where: { id: task.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.dueDate !== undefined ? { dueDate: new Date(input.dueDate) } : {}),
        ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
        ...(sanitizedCoOwnerIds !== undefined ? { coOwnerIds: sanitizedCoOwnerIds } : {}),
        ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
        ...(input.progressPct !== undefined ? { progressPct: input.progressPct } : {}),
        ...(input.hasBlocker !== undefined ? { hasBlocker: input.hasBlocker } : {}),
        ...(input.blockerNote !== undefined ? { blockerNote: input.blockerNote } : {}),
        ...(input.checklist !== undefined
          ? { checklist: input.checklist as Prisma.InputJsonValue }
          : {}),
        ...(shouldMoveInProgress ? { status: 'IN_PROGRESS' } : {}),
        ...(input.progressPct !== undefined || input.note !== undefined
          ? { lastProgressUpdatedAt: now }
          : {}),
      },
      include: TASK_INCLUDE,
    });

    if (sanitizedCoOwnerIds !== undefined) {
      const newlyAdded = sanitizedCoOwnerIds.filter((uid) => !task.coOwnerIds.includes(uid));
      if (newlyAdded.length > 0) {
        await this.prisma.notification.createMany({
          data: newlyAdded
            .filter((coId) => coId !== actor.id)
            .map((coId) => ({
              userId: coId,
              title: `Bạn được thêm phối hợp nhiệm vụ ${updated.code}`,
              body: `${updated.title} (Chủ trì: ${updated.owner.fullName})`,
              link: `/my-tasks`,
            })),
        });
      }
    }

    if (input.note || input.progressPct !== undefined) {
      await this.prisma.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          logType: 'PROGRESS',
          content:
            input.note ??
            `Cập nhật tiến độ nhiệm vụ lên ${updated.progressPct}%.`,
        },
      });
    }

    return this.enrichTask(updated);
  }

  /**
   * 2-Level Completion Reporting (Điều 6.2, 11.1, 11.3, 11.4).
   */
  async reportComplete(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = ReportCompleteSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin văn bản kết quả eOffice không hợp lệ.',
      );
    }
    const input = parsed.data;
    const task = await this.getTaskOrThrow(id);

    await assertActionAllowed({
      actor,
      action: 'report_complete',
      ctx: {
        ownerId: task.ownerId,
        coOwnerIds: task.coOwnerIds,
        teamId: task.teamId,
      },
      auditService: this.auditService,
      resourceType: 'task',
      resourceId: task.id,
      ipAddress,
    });

    if (task.status !== 'IN_PROGRESS' && task.status !== 'NOT_STARTED') {
      throw new BadRequestException(
        'Chỉ có thể báo cáo hoàn thành nhiệm vụ đang xử lý hoặc chưa bắt đầu.',
      );
    }

    // Condition 1: 100% checklist done
    const checklist = (Array.isArray(task.checklist) ? task.checklist : []) as ChecklistItem[];
    const unfinishedChecklist = checklist.filter((c) => !c.done);
    if (unfinishedChecklist.length > 0) {
      throw new BadRequestException(
        `Chưa hoàn thành đủ checklist (còn ${unfinishedChecklist.length} mục chưa tích xong).`,
      );
    }

    // Condition 2: All non-canceled subtasks completed
    const unfinishedSubtasks = task.subTasks.filter(
      (s) => s.status !== 'COMPLETED' && s.status !== 'CANCELED',
    );
    if (unfinishedSubtasks.length > 0) {
      throw new BadRequestException(
        `Còn ${unfinishedSubtasks.length} việc con chưa hoàn thành.`,
      );
    }

    const nextStatus = resolveReportTargetStatus({
      ownerId: task.ownerId,
      ownerRole: task.owner.systemRole as SystemRole,
      teamId: task.teamId,
      teamLeaderId: task.team?.leaderId ?? null,
      teamLeaderRole: (task.team?.leader.systemRole as SystemRole) ?? null,
    });

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.task.updateMany({
        where: { id: task.id, status: { in: ['NOT_STARTED', 'IN_PROGRESS'] } },
        data: {
          status: nextStatus,
          progressPct: 100,
          reportSubmittedAt: now,
          ttApprovedAt: null,
          lastProgressUpdatedAt: now,
        },
      });
      if (transitioned.count === 0) {
        throw new BadRequestException(
          'Trạng thái nhiệm vụ đã thay đổi. Vui lòng tải lại trước khi báo cáo hoàn thành.',
        );
      }

      await tx.taskResultDoc.createMany({
        data: input.resultDocs.map((doc) => ({
          taskId: task.id,
          docNo: doc.docNo,
          docDate: new Date(doc.docDate),
          summary: doc.summary,
          eofficeStatus: doc.eofficeStatus,
        })),
      });

      const docNos = input.resultDocs.map((d) => d.docNo).join(', ');
      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          logType: 'STATUS',
          content: `Báo cáo hoàn thành bằng văn bản eOffice [${docNos}] → Chuyển ${
            nextStatus === 'WAIT_TP' ? 'Chờ Trưởng phòng xác nhận' : 'Chờ Tổ trưởng xác nhận'
          }.${input.note ? ` Ghi chú: ${input.note}` : ''}`,
        },
      });

      return tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: TASK_INCLUDE,
      });
    });

    // Notify next approver (TT or TP)
    if (nextStatus === 'WAIT_TT' && task.team?.leaderId && task.team.leaderId !== actor.id) {
      await this.prisma.notification.create({
        data: {
          userId: task.team.leaderId,
          title: `Chờ Tổ trưởng duyệt: ${task.code}`,
          body: `${actor.fullName} đã báo cáo hoàn thành "${task.title}".`,
          link: '/tasks?visualState=WAIT_TT',
        },
      });
    } else if (nextStatus === 'WAIT_TP') {
      const tpUsers = await this.prisma.user.findMany({
        where: { systemRole: 'TP', isActive: true, NOT: { id: actor.id } },
        select: { id: true },
      });
      if (tpUsers.length > 0) {
        await this.prisma.notification.createMany({
          data: tpUsers.map((tp) => ({
            userId: tp.id,
            title: `Chờ Trưởng phòng duyệt: ${task.code}`,
            body: `${actor.fullName} đã báo cáo hoàn thành "${task.title}".`,
            link: '/tasks?visualState=WAIT_TP',
          })),
        });
      }
    }

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'report_complete',
      resourceType: 'task',
      resourceId: task.id,
      outcome: 'ALLOWED',
      reason: `Báo cáo hoàn thành → ${nextStatus}`,
      ipAddress,
    });

    return this.enrichTask(updated);
  }

  async approveTt(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = ApproveTtSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw new BadRequestException('Dữ liệu xác nhận Tổ trưởng không hợp lệ.');
    }

    const task = await this.getTaskOrThrow(id);
    await assertActionAllowed({
      actor,
      action: 'approve_tt',
      ctx: {
        teamId: task.teamId,
        teamLeaderId: task.team?.leaderId ?? null,
      },
      auditService: this.auditService,
      resourceType: 'task',
      resourceId: task.id,
      ipAddress,
    });

    if (task.status !== 'WAIT_TT') {
      throw new BadRequestException('Nhiệm vụ không ở trạng thái Chờ Tổ trưởng xác nhận.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.task.updateMany({
        where: { id: task.id, status: 'WAIT_TT' },
        data: {
          status: 'WAIT_TP',
          ttNote: parsed.data.ttNote ?? null,
          ttApprovedAt: new Date(),
        },
      });
      if (transitioned.count === 0) {
        throw new BadRequestException('Nhiệm vụ đã được xử lý trước đó.');
      }

      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          logType: 'STATUS',
          content: `Tổ trưởng ${actor.fullName} xác nhận đạt yêu cầu → Trình Trưởng phòng phê duyệt.${
            parsed.data.ttNote ? ` Nhận xét: ${parsed.data.ttNote}` : ''
          }`,
        },
      });

      return tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: TASK_INCLUDE,
      });
    });

    const tpUsers = await this.prisma.user.findMany({
      where: { systemRole: 'TP', isActive: true },
      select: { id: true },
    });
    if (tpUsers.length > 0) {
      await this.prisma.notification.createMany({
        data: tpUsers.map((tp) => ({
          userId: tp.id,
          title: `Tổ trưởng đã duyệt — Chờ TP xác nhận: ${task.code}`,
          body: `${actor.fullName} trình duyệt hoàn thành nhiệm vụ "${task.title}".`,
          link: '/tasks?visualState=WAIT_TP',
        })),
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'approve_tt',
      resourceType: 'task',
      resourceId: task.id,
      outcome: 'ALLOWED',
      reason: 'Tổ trưởng xác nhận → WAIT_TP',
      ipAddress,
    });

    return this.enrichTask(updated);
  }

  async returnTt(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = ReturnTaskSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Bắt buộc nhập lý do trả lại.',
      );
    }

    const task = await this.getTaskOrThrow(id);
    await assertActionAllowed({
      actor,
      action: 'approve_tt',
      ctx: {
        teamId: task.teamId,
        teamLeaderId: task.team?.leaderId ?? null,
      },
      auditService: this.auditService,
      resourceType: 'task',
      resourceId: task.id,
      ipAddress,
    });

    if (task.status !== 'WAIT_TT') {
      throw new BadRequestException('Nhiệm vụ không ở trạng thái Chờ Tổ trưởng xác nhận.');
    }

    // PRD Section 4.1: Returning keeps due_date unchanged and increments returnedCount
    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.task.updateMany({
        where: { id: task.id, status: 'WAIT_TT' },
        data: {
          status: 'IN_PROGRESS',
          returnedCount: { increment: 1 },
          ttNote: parsed.data.reason,
        },
      });
      if (transitioned.count === 0) {
        throw new BadRequestException('Nhiệm vụ đã được xử lý trước đó.');
      }

      const next = await tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: TASK_INCLUDE,
      });

      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          logType: 'STATUS',
          content: `Tổ trưởng ${actor.fullName} yêu cầu chỉnh sửa / trả lại (lần ${next.returnedCount}, giữ nguyên hạn cuối): ${parsed.data.reason}`,
        },
      });

      return tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: TASK_INCLUDE,
      });
    });

    if (task.ownerId !== actor.id) {
      await this.prisma.notification.create({
        data: {
          userId: task.ownerId,
          title: `Tổ trưởng trả lại nhiệm vụ ${task.code}`,
          body: `Lý do: ${parsed.data.reason}`,
          link: '/my-tasks',
        },
      });
    }

    return this.enrichTask(updated);
  }

  async approveTp(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = ApproveTpSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Vui lòng đánh giá chất lượng từ 1 đến 5 sao.',
      );
    }

    const task = await this.getTaskOrThrow(id);
    await assertActionAllowed({
      actor,
      action: 'approve_tp',
      ctx: { teamId: task.teamId, ownerId: task.ownerId },
      auditService: this.auditService,
      resourceType: 'task',
      resourceId: task.id,
      ipAddress,
    });

    if (task.status !== 'WAIT_TP') {
      throw new BadRequestException('Nhiệm vụ không ở trạng thái Chờ Trưởng phòng xác nhận.');
    }

    const onBehalf = Boolean(actor.systemRole === 'PP' && actor.activeDelegation);
    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.task.updateMany({
        where: { id: task.id, status: 'WAIT_TP' },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          qualityRating: parsed.data.qualityRating,
          tpNote: parsed.data.tpNote ?? null,
        },
      });
      if (transitioned.count === 0) {
        throw new BadRequestException('Nhiệm vụ đã được phê duyệt hoặc thay đổi trạng thái trước đó.');
      }

      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          onBehalfOfTp: onBehalf,
          logType: 'STATUS',
          content: `${onBehalf ? '[Điều hành thay Trưởng phòng] ' : ''}${actor.fullName} xác nhận HOÀN THÀNH (${parsed.data.qualityRating}/5★) và khóa nhiệm vụ.${
            parsed.data.tpNote ? ` Nhận xét: ${parsed.data.tpNote}` : ''
          }`,
        },
      });

      return tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: TASK_INCLUDE,
      });
    });

    if (task.ownerId !== actor.id) {
      await this.prisma.notification.create({
        data: {
          userId: task.ownerId,
          title: `Đã duyệt hoàn thành nhiệm vụ ${task.code} (${parsed.data.qualityRating}/5★)`,
          body: `${actor.fullName} đã xác nhận hoàn thành "${task.title}".`,
          link: '/my-tasks',
        },
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      onBehalfOfTp: onBehalf,
      action: 'approve_tp',
      resourceType: 'task',
      resourceId: task.id,
      outcome: 'ALLOWED',
      reason: `Đóng việc hoàn thành (${parsed.data.qualityRating}/5★)`,
      ipAddress,
    });

    return this.enrichTask(updated);
  }

  async returnTp(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = ReturnTaskSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Bắt buộc nhập lý do trả lại.',
      );
    }

    const task = await this.getTaskOrThrow(id);
    await assertActionAllowed({
      actor,
      action: 'approve_tp',
      ctx: { teamId: task.teamId },
      auditService: this.auditService,
      resourceType: 'task',
      resourceId: task.id,
      ipAddress,
    });

    if (task.status !== 'WAIT_TP') {
      throw new BadRequestException('Nhiệm vụ không ở trạng thái Chờ Trưởng phòng xác nhận.');
    }

    const onBehalf = Boolean(actor.systemRole === 'PP' && actor.activeDelegation);
    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.task.updateMany({
        where: { id: task.id, status: 'WAIT_TP' },
        data: {
          status: 'IN_PROGRESS',
          returnedCount: { increment: 1 },
          tpNote: parsed.data.reason,
        },
      });
      if (transitioned.count === 0) {
        throw new BadRequestException('Nhiệm vụ đã được xử lý trước đó.');
      }

      const next = await tx.task.findUniqueOrThrow({
        where: { id: task.id },
        select: { returnedCount: true },
      });

      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          onBehalfOfTp: onBehalf,
          logType: 'STATUS',
          content: `${onBehalf ? '[Điều hành thay Trưởng phòng] ' : ''}${actor.fullName} trả lại để hoàn thiện (lần ${next.returnedCount}, giữ nguyên hạn cuối): ${parsed.data.reason}`,
        },
      });

      return tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: TASK_INCLUDE,
      });
    });

    if (task.ownerId !== actor.id) {
      await this.prisma.notification.create({
        data: {
          userId: task.ownerId,
          title: `Trưởng phòng trả lại nhiệm vụ ${task.code}`,
          body: `Lý do: ${parsed.data.reason}`,
          link: '/my-tasks',
        },
      });
    }

    return this.enrichTask(updated);
  }

  async cancel(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = CancelTaskSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Bắt buộc nhập lý do hủy.',
      );
    }

    const task = await this.getTaskOrThrow(id);
    await assertActionAllowed({
      actor,
      action: 'cancel_task',
      auditService: this.auditService,
      resourceType: 'task',
      resourceId: task.id,
      ipAddress,
    });

    if (task.status === 'COMPLETED' || task.status === 'CANCELED') {
      throw new BadRequestException('Không thể hủy nhiệm vụ đã hoàn thành hoặc đã hủy.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.task.updateMany({
        where: { id: task.id, status: { notIn: ['COMPLETED', 'CANCELED'] } },
        data: {
          status: 'CANCELED',
          cancelReason: parsed.data.cancelReason,
        },
      });
      if (transitioned.count === 0) {
        throw new BadRequestException('Nhiệm vụ đã hoàn thành hoặc đã hủy trước đó.');
      }

      await tx.taskLog.create({
        data: {
          taskId: task.id,
          actorId: actor.id,
          logType: 'STATUS',
          content: `Trưởng phòng ${actor.fullName} đã HỦY nhiệm vụ ${task.code} (mã NV không tái sử dụng). Lý do: ${parsed.data.cancelReason}`,
        },
      });

      return tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: TASK_INCLUDE,
      });
    });

    if (task.ownerId !== actor.id) {
      await this.prisma.notification.create({
        data: {
          userId: task.ownerId,
          title: `Nhiệm vụ ${task.code} đã bị hủy`,
          body: `Lý do: ${parsed.data.cancelReason}`,
          link: '/tasks',
        },
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'cancel_task',
      resourceType: 'task',
      resourceId: task.id,
      outcome: 'ALLOWED',
      reason: parsed.data.cancelReason,
      ipAddress,
    });

    return this.enrichTask(updated);
  }

  async addLog(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const parsed = CreateLogSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Nội dung ghi chú không hợp lệ.',
      );
    }

    const task = await this.getTaskOrThrow(id);
    this.ensureTaskVisible(actor, task);

    const { logType, content } = parsed.data;

    if (logType === 'LDS_DIRECTIVE') {
      await assertActionAllowed({
        actor,
        action: 'give_lds_directive',
        auditService: this.auditService,
        resourceType: 'task',
        resourceId: task.id,
        ipAddress,
      });
    } else if (logType === 'COORD_OPINION') {
      await assertActionAllowed({
        actor,
        action: 'give_coord_opinion',
        ctx: { teamId: task.teamId, teamLeaderId: task.team?.leaderId ?? null },
        auditService: this.auditService,
        resourceType: 'task',
        resourceId: task.id,
        ipAddress,
      });
    } else if (actor.systemRole === 'LDS') {
      await assertActionAllowed({
        actor,
        action: 'edit_task_execution',
        auditService: this.auditService,
        resourceType: 'task',
        resourceId: task.id,
        ipAddress,
      });
    }

    return this.prisma.taskLog.create({
      data: {
        taskId: task.id,
        actorId: actor.id,
        onBehalfOfTp: Boolean(actor.systemRole === 'PP' && actor.activeDelegation),
        logType,
        content,
      },
      include: {
        actor: {
          select: { id: true, fullName: true, officialTitle: true, systemRole: true },
        },
      },
    });
  }
}
