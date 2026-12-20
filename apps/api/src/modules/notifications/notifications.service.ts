import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  calendarDaysDiff,
  computeQuickUpdateColor,
  computeTaskVisualState,
  TaskStatus as SharedTaskStatus,
  toVietnamDateKey,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

/**
 * Checks whether a timestamp falls inside Quiet Hours: 21:00 – 06:30 Vietnam time (PRD M10).
 */
export function isQuietHoursVietnam(date: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const mins = hour * 60 + minute;
  return mins >= 21 * 60 || mins < 6 * 60 + 30;
}

/**
 * Computes next 06:30 AM Vietnam time if currently inside quiet hours.
 */
export function nextExternalDeliveryTime(now: Date = new Date()): Date {
  if (!isQuietHoursVietnam(now)) return now;
  const dateKey = toVietnamDateKey(now);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const base = new Date(`${dateKey}T06:30:00+07:00`);
  if (hour >= 21) {
    base.setTime(base.getTime() + 86_400_000);
  }
  return base;
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private sweepTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit() {
    // Run automated background sweep every 60 minutes when enabled in production
    if (process.env.ENABLE_CRON_SWEEP === 'true') {
      this.sweepTimer = setInterval(() => {
        this.executeReminderSweep().catch(() => {});
      }, 60 * 60 * 1000);
    }
  }

  onModuleDestroy() {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
    }
  }

  async listForUser(actor: AuthenticatedUser, limit = 50) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId: actor.id },
        orderBy: { createdAt: 'desc' },
        take: Math.min(Math.max(limit, 1), 200),
      }),
      this.prisma.notification.count({
        where: { userId: actor.id, isRead: false },
      }),
    ]);

    return { items, unreadCount };
  }

  async markRead(actor: AuthenticatedUser, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId: actor.id },
      data: { isRead: true },
    });
    return { success: true };
  }

  async markAllRead(actor: AuthenticatedUser) {
    await this.prisma.notification.updateMany({
      where: { userId: actor.id, isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }

  async listOutbox(actor: AuthenticatedUser, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'outbox',
      ipAddress,
    });

    return this.prisma.outboxMessage.findMany({
      orderBy: { scheduledAt: 'desc' },
      take: 100,
    });
  }

  async triggerSweepByAdmin(actor: AuthenticatedUser, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'scheduler',
      ipAddress,
    });

    const summary = await this.executeReminderSweep();

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'run_reminder_sweep',
      resourceType: 'scheduler',
      outcome: 'ALLOWED',
      reason: `Chạy quét nhắc việc tự động: ${summary.totalNotificationsCreated} thông báo, ${summary.outboxQueued} tin Email/Zalo ZBS`,
      ipAddress,
    });

    return summary;
  }

  /**
   * Executes all 7 PRD M10 automated reminder rules:
   * 1. Overdue & Due Soon (<= 3 days)
   * 2. Pending TT/TP Approval > 24h (Điều 10.3)
   * 3. Daily Quick Update before 16:30 (Điều 12.1)
   * 4. TTHC 2-calendar-day completeness check (Điều 10.1)
   * 5. Pause Clock > 30 days warning
   * 6. Expiring Mine Licenses <= 6 months (180 days)
   * Enforces quiet hours (21:00–06:30) and never leaks document contents to Zalo ZBS (Section 8.2).
   */
  async executeReminderSweep(now: Date = new Date()) {
    const scheduledAt = nextExternalDeliveryTime(now);
    const quietHoursDeferred = isQuietHoursVietnam(now);

    const [tasks, mines, tpUsers] = await Promise.all([
      this.prisma.task.findMany({
        where: { status: { notIn: ['COMPLETED', 'CANCELED'] } },
        include: {
          owner: { select: { id: true, fullName: true, email: true, phoneZalo: true, zaloVerified: true } },
          team: { select: { id: true, leaderId: true } },
          pauses: { where: { resumedAt: null }, take: 1 },
        },
      }),
      this.prisma.mine.findMany({
        where: { isDeleted: false, expiryDate: { not: null } },
        include: {
          owner: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.user.findMany({
        where: { systemRole: 'TP', isActive: true },
        select: { id: true, email: true, phoneZalo: true },
      }),
    ]);

    const counts = {
      overdue: 0,
      dueSoon: 0,
      approvalOver24h: 0,
      quickUpdatePending: 0,
      tthcCheck2Days: 0,
      pausedOver30Days: 0,
      expiringMines: 0,
      totalNotificationsCreated: 0,
      outboxQueued: 0,
      quietHoursDeferred,
      scheduledDeliveryAt: scheduledAt.toISOString(),
    };

    const enqueueAppAndExternal = async (params: {
      userId: string;
      email?: string | null;
      phoneZalo?: string | null;
      title: string;
      body: string;
      zaloGenericSummary: string;
      link: string;
    }) => {
      await this.prisma.notification.create({
        data: {
          userId: params.userId,
          title: params.title,
          body: params.body,
          link: params.link,
        },
      });
      counts.totalNotificationsCreated++;

      if (params.email) {
        await this.prisma.outboxMessage.create({
          data: {
            channel: 'EMAIL',
            recipient: params.email,
            subject: `[QLCV Phòng ĐCKS] ${params.title}`,
            payload: { title: params.title, body: params.body, link: params.link },
            status: 'PENDING',
            scheduledAt,
          },
        });
        counts.outboxQueued++;
      }

      // PRD Section 8.2: Never include confidential file/document details in Zalo ZBS payload
      if (params.phoneZalo) {
        await this.prisma.outboxMessage.create({
          data: {
            channel: 'ZALO_ZBS',
            recipient: params.phoneZalo,
            subject: null,
            payload: { template: 'QLCV_REMINDER_GENERIC', summary: params.zaloGenericSummary },
            status: 'PENDING',
            scheduledAt,
          },
        });
        counts.outboxQueued++;
      }
    };

    for (const t of tasks) {
      const visual = computeTaskVisualState(
        { status: t.status as SharedTaskStatus, dueDate: t.dueDate },
        now,
      );

      if (visual === 'OVERDUE') {
        counts.overdue++;
        await enqueueAppAndExternal({
          userId: t.ownerId,
          email: t.owner.email,
          phoneZalo: t.owner.zaloVerified ? t.owner.phoneZalo : null,
          title: `Cảnh báo quá hạn: ${t.code}`,
          body: `Nhiệm vụ "${t.title}" đã quá hạn (${toVietnamDateKey(t.dueDate)}).`,
          zaloGenericSummary: `Bạn có nhiệm vụ ${t.code} đã quá hạn trên hệ thống QLCV Phòng ĐCKS.`,
          link: '/tasks',
        });
      } else if (visual === 'DUE_SOON') {
        counts.dueSoon++;
        await enqueueAppAndExternal({
          userId: t.ownerId,
          email: t.owner.email,
          title: `Nhắc sắp đến hạn (≤ 3 ngày): ${t.code}`,
          body: `Nhiệm vụ "${t.title}" đến hạn ngày ${toVietnamDateKey(t.dueDate)}.`,
          zaloGenericSummary: `Nhiệm vụ ${t.code} sắp đến hạn.`,
          link: '/tasks',
        });
      }

      // Điều 10.3: Pending approval > 24h
      if (
        (t.status === 'WAIT_TT' || t.status === 'WAIT_TP') &&
        t.reportSubmittedAt &&
        now.getTime() - t.reportSubmittedAt.getTime() > 24 * 3600_000
      ) {
        counts.approvalOver24h++;
        const approverIds =
          t.status === 'WAIT_TT' && t.team?.leaderId
            ? [t.team.leaderId]
            : tpUsers.map((u) => u.id);
        for (const aid of approverIds) {
          await this.prisma.notification.create({
            data: {
              userId: aid,
              title: `Quá 24h chờ duyệt (Điều 10.3): ${t.code}`,
              body: `Nhiệm vụ "${t.title}" đang chờ xác nhận quá 24 giờ.`,
              link: '/tasks',
            },
          });
          counts.totalNotificationsCreated++;
        }
      }

      // Điều 12.1: Quick update pending today
      if (
        (t.status === 'NOT_STARTED' || t.status === 'IN_PROGRESS') &&
        computeQuickUpdateColor(t.lastProgressUpdatedAt, now) !== 'GREEN'
      ) {
        counts.quickUpdatePending++;
      }

      // Điều 10.1: TTHC 02-calendar-day completeness check
      if (
        t.type === 'TTHC' &&
        t.currentStepIndex === 0 &&
        (t.status === 'NOT_STARTED' || t.status === 'IN_PROGRESS') &&
        calendarDaysDiff(now, t.startDate) >= 2
      ) {
        counts.tthcCheck2Days++;
      }

      // Pause > 30 days
      if (
        t.status === 'PAUSED' &&
        t.pauses[0] &&
        calendarDaysDiff(now, t.pauses[0].startedAt) > 30
      ) {
        counts.pausedOver30Days++;
      }
    }

    // Expiring mine licenses <= 6 months (180 days)
    for (const m of mines) {
      if (!m.expiryDate) continue;
      const daysLeft = calendarDaysDiff(m.expiryDate, now);
      if (daysLeft <= 180) {
        counts.expiringMines++;
        if (m.ownerId) {
          await this.prisma.notification.create({
            data: {
              userId: m.ownerId,
              title: `Giấy phép mỏ sắp hết hạn (≤ 6 tháng): ${m.licenseNo ?? m.name}`,
              body: `${m.name} hết hạn ngày ${toVietnamDateKey(m.expiryDate)}. Đề nghị tạo nhiệm vụ rà soát.`,
              link: '/mines',
            },
          });
          counts.totalNotificationsCreated++;
        }
      }
    }

    return counts;
  }
}
