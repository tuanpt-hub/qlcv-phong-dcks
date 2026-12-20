import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  calendarDaysDiff,
  canDo,
  canViewTask,
  canViewTeam,
  computeQuickUpdateColor,
  computeTaskVisualState,
  CreateTeamSchema,
  TaskStatus as SharedTaskStatus,
  UpdateTeamSchema,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { getMondayDateKey } from '../schedules/schedules.service';
import { TASK_LIST_INCLUDE } from '../tasks/tasks.service';

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listScoped(actor: AuthenticatedUser) {
    const canSeeAllTeams =
      actor.systemRole === 'TP' ||
      actor.systemRole === 'PP' ||
      actor.systemRole === 'LDS' ||
      actor.systemRole === 'ADMIN';

    const teams = await this.prisma.team.findMany({
      where: {
        isArchived: false,
        ...(canSeeAllTeams
          ? {}
          : {
              OR: [
                { leaderId: actor.id },
                { members: { some: { userId: actor.id } } },
              ],
            }),
      },
      orderBy: { name: 'asc' },
      include: {
        leader: {
          select: { id: true, fullName: true, officialTitle: true, systemRole: true },
        },
        coordinator: {
          select: { id: true, fullName: true, officialTitle: true },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                officialTitle: true,
                systemRole: true,
                areaSummary: true,
              },
            },
          },
        },
        tasks: {
          where: { status: { not: 'CANCELED' } },
          select: {
            id: true,
            status: true,
            dueDate: true,
            ownerId: true,
            coOwnerIds: true,
            watcherIds: true,
            teamId: true,
          },
        },
      },
    });

    const now = new Date();
    return teams
      .filter((t) =>
        canViewTeam(actor, {
          id: t.id,
          leaderId: t.leaderId,
          memberIds: t.members.map((m) => m.userId),
        }),
      )
      .map((t) => {
        const visibleTasks = t.tasks.filter((tk) => canViewTask(actor, tk));
        const waitTtCount = visibleTasks.filter((tk) => tk.status === 'WAIT_TT').length;
        const overdueCount = visibleTasks.filter(
          (tk) =>
            computeTaskVisualState(
              { status: tk.status as SharedTaskStatus, dueDate: tk.dueDate },
              now,
            ) === 'OVERDUE',
        ).length;
        const completedCount = visibleTasks.filter((tk) => tk.status === 'COMPLETED').length;

        return {
          id: t.id,
          name: t.name,
          type: t.type,
          description: t.description,
          leaderId: t.leaderId,
          leader: t.leader,
          coordinatorId: t.coordinatorId,
          coordinator: t.coordinator,
          progressPct: t.progressPct,
          startDate: t.startDate,
          endDate: t.endDate,
          milestones: t.milestones,
          memberIds: t.members.map((m) => m.userId),
          members: t.members.map((m) => m.user),
          stats: {
            total: visibleTasks.length,
            active: visibleTasks.length - completedCount,
            waitTt: waitTtCount,
            overdue: overdueCount,
            completed: completedCount,
          },
          permissions: {
            canEditTeam: canDo(actor, 'edit_team', {
              teamId: t.id,
              teamLeaderId: t.leaderId,
            }).allowed,
            canChangeLeader: canDo(actor, 'change_team_leader').allowed,
            canAssignInTeam: canDo(actor, 'assign_in_team', {
              teamId: t.id,
              teamLeaderId: t.leaderId,
            }).allowed,
          },
        };
      });
  }

  /**
   * Full Working Group Detail backing all 8 M08 view modes:
   * Weekly, Gantt & Milestones, Wait-TT Approval, List, Kanban, Activity Feed, Team Schedule, Members.
   */
  async getDetail(actor: AuthenticatedUser, teamId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        leader: {
          select: { id: true, fullName: true, officialTitle: true, systemRole: true },
        },
        coordinator: {
          select: { id: true, fullName: true, officialTitle: true },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                fullName: true,
                officialTitle: true,
                systemRole: true,
                areaSummary: true,
              },
            },
          },
        },
      },
    });
    if (!team) throw new NotFoundException('Không tìm thấy Tổ công tác.');

    const memberIds = team.members.map((m) => m.userId);
    if (!canViewTeam(actor, { id: team.id, leaderId: team.leaderId, memberIds })) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Bạn không phải thành viên của Tổ công tác này theo Quy chế làm việc.',
        regulationRef: 'Mục 3.1 PRD / Quy chế làm việc',
      });
    }

    const weekStartKey = getMondayDateKey();
    const weekStartDate = new Date(`${weekStartKey}T00:00:00.000Z`);

    const [rawTasks, teamSchedules] = await Promise.all([
      this.prisma.task.findMany({
        where: { teamId: team.id, status: { not: 'CANCELED' } },
        orderBy: [{ dueDate: 'asc' }, { seqNo: 'desc' }],
        include: {
          ...TASK_LIST_INCLUDE,
          subTasks: {
            select: { id: true, code: true, title: true, status: true, ownerId: true },
          },
        },
      }),
      this.prisma.schedule.findMany({
        where: {
          weekStartDate,
          userId: { in: memberIds },
        },
        include: {
          user: { select: { id: true, fullName: true, officialTitle: true } },
        },
        orderBy: [{ dayOfWeek: 'asc' }, { slot: 'asc' }],
      }),
    ]);

    const now = new Date();
    // PRD Section 3.1: Inside a team, CV only sees tasks where CV is owner or co-owner
    const tasks = rawTasks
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

    // Fetch only the 40 most recent activity logs across visible team tasks via indexed query
    const visibleTaskIds = tasks.map((t) => t.id);
    const taskLookup = new Map(tasks.map((t) => [t.id, t]));
    const recentLogs =
      visibleTaskIds.length > 0
        ? await this.prisma.taskLog.findMany({
            where: { taskId: { in: visibleTaskIds } },
            orderBy: { createdAt: 'desc' },
            take: 40,
            include: {
              actor: {
                select: {
                  id: true,
                  fullName: true,
                  officialTitle: true,
                  systemRole: true,
                },
              },
            },
          })
        : [];

    const activityFeed = recentLogs.map((l) => {
      const tk = taskLookup.get(l.taskId);
      return {
        ...l,
        taskCode: tk?.code ?? '',
        taskTitle: tk?.title ?? '',
      };
    });

    const waitTtQueue = tasks.filter((t) => t.status === 'WAIT_TT');

    return {
      id: team.id,
      name: team.name,
      type: team.type,
      description: team.description,
      leaderId: team.leaderId,
      leader: team.leader,
      coordinatorId: team.coordinatorId,
      coordinator: team.coordinator,
      progressPct: team.progressPct,
      startDate: team.startDate,
      endDate: team.endDate,
      milestones: Array.isArray(team.milestones) ? team.milestones : [],
      memberIds,
      members: team.members.map((m) => ({
        ...m.user,
        ownedCount: tasks.filter(
          (t) => t.ownerId === m.user.id && t.status !== 'COMPLETED',
        ).length,
        completedCount: tasks.filter(
          (t) => t.ownerId === m.user.id && t.status === 'COMPLETED',
        ).length,
      })),
      tasks,
      waitTtQueue,
      activityFeed,
      weekStartDate: weekStartKey,
      teamSchedules,
      permissions: {
        canEditTeam: canDo(actor, 'edit_team', {
          teamId: team.id,
          teamLeaderId: team.leaderId,
        }).allowed,
        canChangeLeader: canDo(actor, 'change_team_leader').allowed,
        canAssignInTeam: canDo(actor, 'assign_in_team', {
          teamId: team.id,
          teamLeaderId: team.leaderId,
        }).allowed,
        canApproveTt: canDo(actor, 'approve_tt', {
          teamId: team.id,
          teamLeaderId: team.leaderId,
        }).allowed,
      },
    };
  }

  async create(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'create_team',
      auditService: this.auditService,
      resourceType: 'team',
      ipAddress,
    });

    const parsed = CreateTeamSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin tạo Tổ công tác không hợp lệ.',
      );
    }

    const input = parsed.data;
    const uniqueMemberIds = Array.from(
      new Set([
        input.leaderId,
        ...(input.coordinatorId ? [input.coordinatorId] : []),
        ...input.memberIds,
      ]),
    );

    const created = await this.prisma.team.create({
      data: {
        name: input.name,
        type: input.type,
        description: input.description ?? null,
        leaderId: input.leaderId,
        coordinatorId: input.coordinatorId ?? null,
        startDate: input.startDate ? new Date(input.startDate) : null,
        endDate: input.endDate ? new Date(input.endDate) : null,
        milestones: input.milestones as Prisma.InputJsonValue,
        members: {
          createMany: {
            data: uniqueMemberIds.map((userId) => ({ userId })),
          },
        },
      },
      include: {
        leader: { select: { id: true, fullName: true, officialTitle: true } },
        members: { select: { userId: true } },
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      onBehalfOfTp: Boolean(actor.systemRole === 'PP' && actor.activeDelegation),
      action: 'create_team',
      resourceType: 'team',
      resourceId: created.id,
      outcome: 'ALLOWED',
      reason: `Thành lập Tổ công tác: ${created.name}`,
      ipAddress,
    });

    return created;
  }

  async update(
    actor: AuthenticatedUser,
    teamId: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: { members: { select: { userId: true } } },
    });
    if (!team) throw new NotFoundException('Không tìm thấy Tổ công tác.');

    await assertActionAllowed({
      actor,
      action: 'edit_team',
      ctx: { teamId: team.id, teamLeaderId: team.leaderId },
      auditService: this.auditService,
      resourceType: 'team',
      resourceId: team.id,
      ipAddress,
    });

    const parsed = UpdateTeamSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin cập nhật Tổ không hợp lệ.',
      );
    }

    const input = parsed.data;

    // Anti-privilege-escalation (PRD Section 3.2): ONLY TP can change team leader!
    if (input.leaderId && input.leaderId !== team.leaderId) {
      await assertActionAllowed({
        actor,
        action: 'change_team_leader',
        ctx: { teamId: team.id, teamLeaderId: team.leaderId },
        auditService: this.auditService,
        resourceType: 'team',
        resourceId: team.id,
        ipAddress,
      });
    }

    const nextLeaderId = input.leaderId ?? team.leaderId;
    const nextCoordId =
      input.coordinatorId !== undefined ? input.coordinatorId : team.coordinatorId;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.memberIds !== undefined) {
        const syncedMembers = Array.from(
          new Set([
            nextLeaderId,
            ...(nextCoordId ? [nextCoordId] : []),
            ...input.memberIds,
          ]),
        );
        await tx.teamMember.deleteMany({ where: { teamId: team.id } });
        await tx.teamMember.createMany({
          data: syncedMembers.map((userId) => ({ teamId: team.id, userId })),
          skipDuplicates: true,
        });
      } else if (input.leaderId !== undefined || input.coordinatorId !== undefined) {
        const mustEnsure = Array.from(
          new Set([nextLeaderId, ...(nextCoordId ? [nextCoordId] : [])]),
        );
        await tx.teamMember.createMany({
          data: mustEnsure.map((userId) => ({ teamId: team.id, userId })),
          skipDuplicates: true,
        });
      }

      return tx.team.update({
        where: { id: team.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.leaderId !== undefined ? { leaderId: input.leaderId } : {}),
          ...(input.coordinatorId !== undefined
            ? { coordinatorId: input.coordinatorId }
            : {}),
          ...(input.progressPct !== undefined ? { progressPct: input.progressPct } : {}),
          ...(input.startDate !== undefined
            ? { startDate: input.startDate ? new Date(input.startDate) : null }
            : {}),
          ...(input.endDate !== undefined
            ? { endDate: input.endDate ? new Date(input.endDate) : null }
            : {}),
          ...(input.milestones !== undefined
            ? { milestones: input.milestones as Prisma.InputJsonValue }
            : {}),
        },
        include: {
          leader: { select: { id: true, fullName: true, officialTitle: true } },
          members: { select: { userId: true } },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      onBehalfOfTp: Boolean(actor.systemRole === 'PP' && actor.activeDelegation),
      action: 'edit_team',
      resourceType: 'team',
      resourceId: team.id,
      outcome: 'ALLOWED',
      reason: `Cập nhật thông tin Tổ công tác: ${updated.name}`,
      ipAddress,
    });

    return updated;
  }
}
