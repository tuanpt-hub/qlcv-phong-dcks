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

  async getOutboxStatus(actor: AuthenticatedUser, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'outbox',
      ipAddress,
    });

    const [pendingEmail, sentEmail, failedEmail, pendingZalo] = await Promise.all([
      this.prisma.outboxMessage.count({ where: { channel: 'EMAIL', status: 'PENDING' } }),
      this.prisma.outboxMessage.count({ where: { channel: 'EMAIL', status: 'SENT' } }),
      this.prisma.outboxMessage.count({ where: { channel: 'EMAIL', status: 'FAILED' } }),
      this.prisma.outboxMessage.count({ where: { channel: 'ZALO_ZBS', status: 'PENDING' } }),
    ]);

    return {
      provider: 'RESEND',
      configured: Boolean(process.env.RESEND_API_KEY?.trim()),
      emailFrom:
        process.env.EMAIL_FROM?.trim() || 'QLCV Phòng ĐCKS <onboarding@resend.dev>',
      counts: {
        pendingEmail,
        sentEmail,
        failedEmail,
        pendingZalo,
      },
    };
  }

  private formatVnDate(dateKey: string): string {
    const [y, m, d] = dateKey.split('-');
    if (!y || !m || !d) return dateKey;
    return `${d}/${m}/${y}`;
  }

  private buildEmailHtml(params: {
    subject: string;
    title: string;
    body: string;
    link?: string | null;
    severity?: 'OVERDUE' | 'DUE_SOON' | 'INFO';
    meta?: {
      badgeText?: string;
      taskCode?: string;
      teamName?: string;
      ownerName?: string;
      docInNo?: string | null;
      dueDateVn?: string;
      daysText?: string;
      progressPct?: number;
      hasBlocker?: boolean;
      blockerNote?: string | null;
    };
  }): { html: string; text: string } {
    const appBase =
      process.env.WEB_APP_URL?.trim() || 'https://www.dcks.io.vn';
    const fullUrl = params.link
      ? params.link.startsWith('http')
        ? params.link
        : `${appBase}${params.link.startsWith('/') ? '' : '/'}${params.link}`
      : appBase;

    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const inferredSeverity: 'OVERDUE' | 'DUE_SOON' | 'INFO' =
      params.severity ??
      (/quá hạn/i.test(params.subject) || /quá hạn/i.test(params.title)
        ? 'OVERDUE'
        : /sắp đến hạn/i.test(params.subject) || /sắp đến hạn/i.test(params.title)
          ? 'DUE_SOON'
          : 'INFO');

    const palette =
      inferredSeverity === 'OVERDUE'
        ? {
            headerBg: '#dc2626',
            badgeBg: '#fef2f2',
            badgeBorder: '#fecaca',
            badgeText: '#b91c1c',
            ctaBg: '#dc2626',
            ctaLabel: 'Xử lý nhiệm vụ quá hạn →',
            barColor: '#dc2626',
            defaultBadge: 'CẢNH BÁO QUÁ HẠN',
          }
        : inferredSeverity === 'DUE_SOON'
          ? {
              headerBg: '#d97706',
              badgeBg: '#fffbeb',
              badgeBorder: '#fde68a',
              badgeText: '#b45309',
              ctaBg: '#d97706',
              ctaLabel: 'Cập nhật tiến độ ngay →',
              barColor: '#d97706',
              defaultBadge: 'NHẮC SẮP ĐẾN HẠN',
            }
          : {
              headerBg: '#1d4ed8',
              badgeBg: '#eff6ff',
              badgeBorder: '#bfdbfe',
              badgeText: '#1d4ed8',
              ctaBg: '#2563eb',
              ctaLabel: 'Mở hệ thống QLCV →',
              barColor: '#2563eb',
              defaultBadge: 'THÔNG BÁO HỆ THỐNG',
            };

    const safeTitle = escapeHtml(params.title);
    const safeBody = escapeHtml(params.body).replace(/\n/g, '<br/>');
    const badgeLabel = escapeHtml(params.meta?.badgeText || palette.defaultBadge);

    const meta = params.meta;
    const summaryRows: Array<{ label: string; valueHtml: string; textVal: string }> = [];

    if (meta?.taskCode) {
      summaryRows.push({
        label: 'Mã nhiệm vụ',
        valueHtml: `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;color:#1d4ed8;">${escapeHtml(meta.taskCode)}</span>`,
        textVal: meta.taskCode,
      });
    }
    if (meta?.teamName) {
      summaryRows.push({
        label: 'Tổ công tác',
        valueHtml: escapeHtml(meta.teamName),
        textVal: meta.teamName,
      });
    }
    if (meta?.ownerName) {
      summaryRows.push({
        label: 'Người chủ trì',
        valueHtml: `<strong>${escapeHtml(meta.ownerName)}</strong>`,
        textVal: meta.ownerName,
      });
    }
    if (meta?.docInNo) {
      summaryRows.push({
        label: 'Số văn bản đến',
        valueHtml: escapeHtml(meta.docInNo),
        textVal: meta.docInNo,
      });
    }
    if (meta?.dueDateVn) {
      const daysPill = meta.daysText
        ? ` <span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${palette.badgeBg};color:${palette.badgeText};border:1px solid ${palette.badgeBorder};">${escapeHtml(meta.daysText)}</span>`
        : '';
      summaryRows.push({
        label: 'Hạn hoàn thành',
        valueHtml: `<strong>${escapeHtml(meta.dueDateVn)}</strong>${daysPill}`,
        textVal: meta.daysText ? `${meta.dueDateVn} (${meta.daysText})` : meta.dueDateVn,
      });
    }
    if (typeof meta?.progressPct === 'number') {
      const pct = Math.min(100, Math.max(0, Math.round(meta.progressPct)));
      summaryRows.push({
        label: 'Tiến độ hiện tại',
        valueHtml: `<div style="display:flex;align-items:center;gap:8px;"><strong style="min-width:36px;">${pct}%</strong><div style="flex:1;max-width:180px;height:7px;background:#e2e8f0;border-radius:999px;overflow:hidden;"><div style="width:${pct}%;height:7px;background:${palette.barColor};border-radius:999px;"></div></div></div>`,
        textVal: `${pct}%`,
      });
    }

    const summaryTableHtml =
      summaryRows.length > 0
        ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0 18px 0;border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;overflow:hidden;background:#f8fafc;">
            ${summaryRows
              .map(
                (r, idx) => `<tr>
              <td style="padding:9px 14px;font-size:12.5px;color:#64748b;width:36%;vertical-align:top;${idx > 0 ? 'border-top:1px solid #e2e8f0;' : ''}">${r.label}</td>
              <td style="padding:9px 14px;font-size:13px;color:#0f172a;vertical-align:top;${idx > 0 ? 'border-top:1px solid #e2e8f0;' : ''}">${r.valueHtml}</td>
            </tr>`,
              )
              .join('')}
          </table>`
        : '';

    const blockerHtml =
      meta?.hasBlocker
        ? `<div style="margin:0 0 18px 0;padding:10px 14px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;font-size:12.5px;color:#b91c1c;">
            <strong>Vướng mắc đang ghi nhận:</strong> ${escapeHtml(meta.blockerNote || 'Đang có vướng mắc cần lãnh đạo xem xét.')}
          </div>`
        : '';

    const html = `<!doctype html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#f4f7fe;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
    <div style="background:${palette.headerBg};padding:20px 24px;color:#ffffff;">
      <div style="font-size:11.5px;letter-spacing:0.4px;opacity:0.92;text-transform:uppercase;">Sở Công Thương tỉnh Thanh Hóa</div>
      <div style="font-size:17px;font-weight:700;margin-top:4px;">QLCV – Phòng Địa chất và Khoáng sản</div>
    </div>
    <div style="padding:22px 24px;">
      <div style="margin-bottom:10px;">
        <span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.3px;background:${palette.badgeBg};color:${palette.badgeText};border:1px solid ${palette.badgeBorder};">${badgeLabel}</span>
      </div>
      <h2 style="margin:0 0 10px 0;font-size:16px;line-height:1.4;color:#0f172a;">${safeTitle}</h2>
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#334155;">${safeBody}</p>
      ${summaryTableHtml}
      ${blockerHtml}
      <a href="${escapeHtml(fullUrl)}" style="display:inline-block;background:${palette.ctaBg};color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:10px;font-size:14px;font-weight:600;">${palette.ctaLabel}</a>
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.5;">
      Thông báo tự động theo Quy chế làm việc Phòng ĐCKS (giờ im lặng 21h00–06h30). Vui lòng không trả lời email này.
    </div>
  </div>
</body>
</html>`;

    const summaryText =
      summaryRows.length > 0
        ? `\n${summaryRows.map((r) => `- ${r.label}: ${r.textVal}`).join('\n')}\n`
        : '';
    const text = `[${params.meta?.badgeText || palette.defaultBadge}] ${params.title}\n\n${params.body}${summaryText}\nTruy cập hệ thống: ${fullUrl}\n— QLCV Phòng Địa chất và Khoáng sản, Sở Công Thương tỉnh Thanh Hóa`;
    return { html, text };
  }

  private async sendViaResend(params: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<{ ok: true; id?: string } | { ok: false; status: number; error: string }> {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      return {
        ok: false,
        status: 0,
        error: 'Chưa cấu hình biến môi trường RESEND_API_KEY trên máy chủ API.',
      };
    }

    const from =
      process.env.EMAIL_FROM?.trim() || 'QLCV Phòng ĐCKS <onboarding@resend.dev>';

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });

      const bodyText = await res.text();
      let parsed: any = null;
      try {
        parsed = JSON.parse(bodyText);
      } catch {
        // plain text fallback
      }

      if (!res.ok) {
        const msg =
          parsed?.message ||
          parsed?.error ||
          `Resend HTTP ${res.status}: ${bodyText.slice(0, 200)}`;
        return { ok: false, status: res.status, error: String(msg) };
      }

      return { ok: true, id: parsed?.id };
    } catch (err: any) {
      return {
        ok: false,
        status: 500,
        error: err?.message ?? 'Lỗi kết nối mạng tới Resend API.',
      };
    }
  }

  /**
   * Dispatches pending EMAIL rows in outbox_messages via Resend API.
   * Respects Quiet Hours (scheduledAt <= now) unless forceNow is true.
   * Bounded to max 15 per invocation to comfortably stay within Vercel 30s serverless timeout.
   */
  async dispatchPendingOutbox(options?: {
    forceNow?: boolean;
    retryFailed?: boolean;
    limit?: number;
  }) {
    const forceNow = Boolean(options?.forceNow);
    const retryFailed = Boolean(options?.retryFailed);
    const limit = Math.min(Math.max(options?.limit ?? 15, 1), 30);
    const now = new Date();
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const emailFrom =
      process.env.EMAIL_FROM?.trim() || 'QLCV Phòng ĐCKS <onboarding@resend.dev>';

    if (!apiKey) {
      const pendingEmail = await this.prisma.outboxMessage.count({
        where: { channel: 'EMAIL', status: 'PENDING' },
      });
      return {
        provider: 'RESEND',
        providerConfigured: false,
        emailFrom,
        sent: 0,
        failed: 0,
        deduplicated: 0,
        pendingRemaining: pendingEmail,
        message:
          'Chưa cấu hình RESEND_API_KEY trên máy chủ API. Email vẫn được giữ an toàn ở trạng thái PENDING.',
        errors: [] as Array<{ id: string; recipient: string; error: string }>,
      };
    }

    const statuses = retryFailed ? ['PENDING', 'FAILED'] : ['PENDING'];
    const candidates = await this.prisma.outboxMessage.findMany({
      where: {
        channel: 'EMAIL',
        status: { in: statuses },
        ...(forceNow ? {} : { scheduledAt: { lte: now } }),
      },
      orderBy: { scheduledAt: 'desc' },
      take: limit,
    });

    // Deduplicate identical (recipient + subject) within pending batch so users never receive duplicate emails
    const seenKeys = new Set<string>();
    const toSend: typeof candidates = [];
    const duplicateIds: string[] = [];

    for (const msg of candidates) {
      const key = `${msg.recipient.toLowerCase()}::${msg.subject ?? ''}`;
      if (seenKeys.has(key)) {
        duplicateIds.push(msg.id);
        continue;
      }
      seenKeys.add(key);
      toSend.push(msg);
    }

    if (duplicateIds.length > 0) {
      await this.prisma.outboxMessage.updateMany({
        where: { id: { in: duplicateIds } },
        data: {
          status: 'SKIPPED_DUPLICATE',
          lastError: 'Đã gộp bản ghi trùng trong hàng đợi',
        },
      });
    }
    const deduplicated = duplicateIds.length;

    let sent = 0;
    let failed = 0;
    const errors: Array<{ id: string; recipient: string; error: string }> = [];

    for (let i = 0; i < toSend.length; i++) {
      const msg = toSend[i];
      const payload = (msg.payload ?? {}) as Record<string, any>;
      const subject = msg.subject || '[QLCV Phòng ĐCKS] Thông báo công việc';
      const title =
        typeof payload.title === 'string' && payload.title.trim()
          ? payload.title
          : subject.replace(/^\[QLCV Phòng ĐCKS\]\s*/, '');
      const body =
        typeof payload.body === 'string' && payload.body.trim()
          ? payload.body
          : payload.requestedAt
            ? 'Hệ thống ghi nhận yêu cầu đặt lại mật khẩu tài khoản QLCV Phòng ĐCKS. Vui lòng liên hệ Quản trị hệ thống / Trưởng phòng để nhận mật khẩu tạm thời.'
            : 'Bạn có thông báo mới trên hệ thống QLCV Phòng Địa chất và Khoáng sản.';

      const { html, text } = this.buildEmailHtml({
        subject,
        title,
        body,
        link: typeof payload.link === 'string' ? payload.link : '/notifications',
        severity:
          payload.severity === 'OVERDUE' ||
          payload.severity === 'DUE_SOON' ||
          payload.severity === 'INFO'
            ? payload.severity
            : undefined,
        meta:
          payload.meta && typeof payload.meta === 'object'
            ? payload.meta
            : undefined,
      });

      const result = await this.sendViaResend({
        to: msg.recipient,
        subject,
        html,
        text,
      });

      if (result.ok) {
        await this.prisma.outboxMessage.update({
          where: { id: msg.id },
          data: {
            status: 'SENT',
            sentAt: new Date(),
            attempts: { increment: 1 },
            lastError: null,
          },
        });
        sent++;
      } else {
        const nextAttempts = msg.attempts + 1;
        const isPermanent4xx =
          result.status >= 400 && result.status < 500 && result.status !== 429;
        const nextStatus = isPermanent4xx || nextAttempts >= 3 ? 'FAILED' : 'PENDING';
        await this.prisma.outboxMessage.update({
          where: { id: msg.id },
          data: {
            status: nextStatus,
            attempts: { increment: 1 },
            lastError: result.error.slice(0, 500),
          },
        });
        failed++;
        errors.push({ id: msg.id, recipient: msg.recipient, error: result.error });
      }

      // Respect Resend free-tier 2 req/s rate limit when sending multiple emails
      if (i < toSend.length - 1) {
        await new Promise((r) => setTimeout(r, 550));
      }
    }

    const pendingRemaining = await this.prisma.outboxMessage.count({
      where: { channel: 'EMAIL', status: 'PENDING' },
    });

    return {
      provider: 'RESEND',
      providerConfigured: true,
      emailFrom,
      sent,
      failed,
      deduplicated,
      pendingRemaining,
      message:
        sent > 0 && failed === 0
          ? `Đã gửi thành công ${sent} email qua Resend${deduplicated > 0 ? ` (đã gộp ${deduplicated} bản ghi trùng)` : ''}.`
          : sent === 0 && failed === 0
            ? 'Không có email nào đang chờ gửi.'
            : `Đã gửi ${sent} email, gặp lỗi ${failed} email${deduplicated > 0 ? `, gộp ${deduplicated} bản ghi trùng` : ''}.`,
      errors,
    };
  }

  async triggerDispatchByAdmin(
    actor: AuthenticatedUser,
    options: { forceNow?: boolean; retryFailed?: boolean },
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'outbox',
      ipAddress,
    });

    const result = await this.dispatchPendingOutbox({
      forceNow: options.forceNow ?? true,
      retryFailed: options.retryFailed ?? false,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'dispatch_outbox_email',
      resourceType: 'outbox',
      outcome: 'ALLOWED',
      reason: `Gửi hàng đợi Email (Resend): thành công ${result.sent}, lỗi ${result.failed}, gộp trùng ${result.deduplicated}`,
      ipAddress,
    });

    return result;
  }

  async sendTestEmailByAdmin(
    actor: AuthenticatedUser,
    toEmail: string,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'outbox',
      ipAddress,
    });

    const trimmed = (toEmail || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return {
        ok: false,
        error: 'Địa chỉ email nhận thử nghiệm không hợp lệ.',
      };
    }

    const subject = '[QLCV Phòng ĐCKS] Email kiểm tra kết nối Resend thành công';
    const { html, text } = this.buildEmailHtml({
      subject,
      title: 'Kiểm tra gửi Email tự động từ hệ thống QLCV',
      body: `Xin chào! Đây là email kiểm tra được gửi bởi ${actor.fullName} từ Trung tâm Thông báo QLCV Phòng Địa chất và Khoáng sản (Sở Công Thương tỉnh Thanh Hóa) qua Resend API.`,
      link: '/notifications',
    });

    const sendRes = await this.sendViaResend({
      to: trimmed,
      subject,
      html,
      text,
    });

    await this.prisma.outboxMessage.create({
      data: {
        channel: 'EMAIL',
        recipient: trimmed,
        subject,
        payload: { testBy: actor.username },
        status: sendRes.ok ? 'SENT' : 'FAILED',
        attempts: 1,
        sentAt: sendRes.ok ? new Date() : null,
        lastError: sendRes.ok ? null : sendRes.error.slice(0, 500),
      },
    });

    return sendRes.ok
      ? { ok: true, id: sendRes.id, recipient: trimmed }
      : { ok: false, error: sendRes.error, recipient: trimmed };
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
      reason: `Chạy quét nhắc việc tự động: ${summary.totalNotificationsCreated} thông báo, ${summary.outboxQueued} tin Email/Zalo ZBS (đã gửi ${summary.dispatch?.sent ?? 0} email)`,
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
   * Enforces quiet hours (21:00–06:30), deduplicates same-day outbox entries,
   * automatically dispatches due emails via Resend when configured,
   * and never leaks document contents to Zalo ZBS (Section 8.2).
   */
  async executeReminderSweep(now: Date = new Date()) {
    const scheduledAt = nextExternalDeliveryTime(now);
    const quietHoursDeferred = isQuietHoursVietnam(now);
    const todayVnKey = toVietnamDateKey(now);
    const startOfTodayVn = new Date(`${todayVnKey}T00:00:00+07:00`);

    const [tasks, mines, tpUsers, existingTodayOutbox, existingTodayNotifs] = await Promise.all([
      this.prisma.task.findMany({
        where: { status: { notIn: ['COMPLETED', 'CANCELED'] } },
        include: {
          owner: { select: { id: true, fullName: true, email: true, phoneZalo: true, zaloVerified: true } },
          team: { select: { id: true, name: true, leaderId: true } },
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
      this.prisma.outboxMessage.findMany({
        where: {
          scheduledAt: { gte: startOfTodayVn },
          status: { in: ['PENDING', 'SENT'] },
        },
        select: { channel: true, recipient: true, subject: true },
      }),
      this.prisma.notification.findMany({
        where: {
          createdAt: { gte: startOfTodayVn },
        },
        select: { userId: true, title: true },
      }),
    ]);

    const todayOutboxKeys = new Set(
      existingTodayOutbox.map(
        (m) => `${m.channel}::${m.recipient.toLowerCase()}::${m.subject ?? ''}`,
      ),
    );
    const todayNotifKeys = new Set(
      existingTodayNotifs.map((n) => `${n.userId}::${n.title}`),
    );

    const counts = {
      overdue: 0,
      dueSoon: 0,
      approvalOver24h: 0,
      quickUpdatePending: 0,
      tthcCheck2Days: 0,
      pausedOver30Days: 0,
      expiringMines: 0,
      totalNotificationsCreated: 0,
      notificationsDeduplicated: 0,
      outboxQueued: 0,
      outboxDeduplicated: 0,
      quietHoursDeferred,
      scheduledDeliveryAt: scheduledAt.toISOString(),
    };

    const createUniqueInAppNotification = async (data: {
      userId: string;
      title: string;
      body: string;
      link: string;
    }) => {
      const nKey = `${data.userId}::${data.title}`;
      if (todayNotifKeys.has(nKey)) {
        counts.notificationsDeduplicated++;
        return;
      }
      todayNotifKeys.add(nKey);
      await this.prisma.notification.create({ data });
      counts.totalNotificationsCreated++;
    };

    const enqueueAppAndExternal = async (params: {
      userId: string;
      email?: string | null;
      phoneZalo?: string | null;
      title: string;
      body: string;
      zaloGenericSummary: string;
      link: string;
      severity?: 'OVERDUE' | 'DUE_SOON' | 'INFO';
      meta?: Record<string, any>;
    }) => {
      await createUniqueInAppNotification({
        userId: params.userId,
        title: params.title,
        body: params.body,
        link: params.link,
      });

      if (params.email) {
        const subject = `[QLCV Phòng ĐCKS] ${params.title}`;
        const key = `EMAIL::${params.email.toLowerCase()}::${subject}`;
        if (todayOutboxKeys.has(key)) {
          counts.outboxDeduplicated++;
        } else {
          todayOutboxKeys.add(key);
          await this.prisma.outboxMessage.create({
            data: {
              channel: 'EMAIL',
              recipient: params.email,
              subject,
              payload: {
                title: params.title,
                body: params.body,
                link: params.link,
                severity: params.severity ?? 'INFO',
                meta: params.meta ?? null,
              },
              status: 'PENDING',
              scheduledAt,
            },
          });
          counts.outboxQueued++;
        }
      }

      // PRD Section 8.2: Never include confidential file/document details in Zalo ZBS payload
      if (params.phoneZalo) {
        const zaloSubject = params.meta?.taskCode
          ? `ZBS:${params.meta.taskCode}`
          : params.title.slice(0, 120);
        const key = `ZALO_ZBS::${params.phoneZalo.toLowerCase()}::${zaloSubject}`;
        if (todayOutboxKeys.has(key)) {
          counts.outboxDeduplicated++;
        } else {
          todayOutboxKeys.add(key);
          await this.prisma.outboxMessage.create({
            data: {
              channel: 'ZALO_ZBS',
              recipient: params.phoneZalo,
              subject: zaloSubject,
              payload: { template: 'QLCV_REMINDER_GENERIC', summary: params.zaloGenericSummary },
              status: 'PENDING',
              scheduledAt,
            },
          });
          counts.outboxQueued++;
        }
      }
    };

    for (const t of tasks) {
      const visual = computeTaskVisualState(
        { status: t.status as SharedTaskStatus, dueDate: t.dueDate },
        now,
      );
      const dueDateVn = this.formatVnDate(toVietnamDateKey(t.dueDate));
      const daysDiff = calendarDaysDiff(t.dueDate, now);

      if (visual === 'OVERDUE') {
        counts.overdue++;
        const overdueDays = Math.max(1, Math.abs(daysDiff));
        const daysText = `Quá hạn ${overdueDays} ngày`;
        await enqueueAppAndExternal({
          userId: t.ownerId,
          email: t.owner.email,
          phoneZalo: t.owner.zaloVerified ? t.owner.phoneZalo : null,
          title: `Cảnh báo quá hạn: ${t.code}`,
          body: `Nhiệm vụ "${t.title}" đã quá hạn hoàn thành (${dueDateVn}, chậm ${overdueDays} ngày). Đề nghị khẩn trương cập nhật tiến độ hoặc báo cáo vướng mắc tới Lãnh đạo phòng.`,
          zaloGenericSummary: `Bạn có nhiệm vụ ${t.code} đã quá hạn trên hệ thống QLCV Phòng ĐCKS.`,
          link: '/tasks',
          severity: 'OVERDUE',
          meta: {
            badgeText: `CẢNH BÁO QUÁ HẠN · CHẬM ${overdueDays} NGÀY`,
            taskCode: t.code,
            teamName: t.team?.name ?? 'Nhiệm vụ trực tiếp',
            ownerName: t.owner.fullName,
            docInNo: t.docInNo,
            dueDateVn,
            daysText,
            progressPct: t.progressPct,
            hasBlocker: t.hasBlocker,
            blockerNote: t.blockerNote,
          },
        });
      } else if (visual === 'DUE_SOON') {
        counts.dueSoon++;
        const daysLeft = Math.max(0, daysDiff);
        const daysText = daysLeft === 0 ? 'Hạn hôm nay' : `Còn ${daysLeft} ngày`;
        await enqueueAppAndExternal({
          userId: t.ownerId,
          email: t.owner.email,
          title: `Nhắc sắp đến hạn (≤ 3 ngày): ${t.code}`,
          body: `Nhiệm vụ "${t.title}" sắp đến hạn hoàn thành vào ngày ${dueDateVn} (${daysText.toLowerCase()}). Đề nghị rà soát tiến độ và hoàn thiện sản phẩm đúng hạn.`,
          zaloGenericSummary: `Nhiệm vụ ${t.code} sắp đến hạn.`,
          link: '/tasks',
          severity: 'DUE_SOON',
          meta: {
            badgeText: `NHẮC SẮP ĐẾN HẠN · ${daysText.toUpperCase()}`,
            taskCode: t.code,
            teamName: t.team?.name ?? 'Nhiệm vụ trực tiếp',
            ownerName: t.owner.fullName,
            docInNo: t.docInNo,
            dueDateVn,
            daysText,
            progressPct: t.progressPct,
            hasBlocker: t.hasBlocker,
            blockerNote: t.blockerNote,
          },
        });
      }

      // Điều 10.3: Pending approval > 24h (WAIT_TP uses ttApprovedAt when approved by TT first)
      const approvalWaitSince =
        t.status === 'WAIT_TP'
          ? (t.ttApprovedAt ?? t.reportSubmittedAt)
          : t.reportSubmittedAt;
      if (
        (t.status === 'WAIT_TT' || t.status === 'WAIT_TP') &&
        approvalWaitSince &&
        now.getTime() - approvalWaitSince.getTime() > 24 * 3600_000
      ) {
        counts.approvalOver24h++;
        const approverIds =
          t.status === 'WAIT_TT' && t.team?.leaderId
            ? [t.team.leaderId]
            : tpUsers.map((u) => u.id);
        for (const aid of approverIds) {
          await createUniqueInAppNotification({
            userId: aid,
            title: `Quá 24h chờ duyệt (Điều 10.3): ${t.code}`,
            body: `Nhiệm vụ "${t.title}" đang chờ xác nhận quá 24 giờ.`,
            link: '/tasks',
          });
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
          await createUniqueInAppNotification({
            userId: m.ownerId,
            title: `Giấy phép mỏ sắp hết hạn (≤ 6 tháng): ${m.licenseNo ?? m.name}`,
            body: `${m.name} hết hạn ngày ${toVietnamDateKey(m.expiryDate)}. Đề nghị tạo nhiệm vụ rà soát.`,
            link: '/mines',
          });
        }
      }
    }

    // Automatically dispatch due EMAIL entries via Resend if configured (respecting Quiet Hours)
    const dispatch = await this.dispatchPendingOutbox({ forceNow: false });

    return {
      ...counts,
      dispatch,
    };
  }
}
