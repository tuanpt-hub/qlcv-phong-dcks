'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { canDo } from '@qlcv/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { LoadingState } from '@/components/LoadingState';
import { IconAlert, IconBell, IconCheck, IconClockZap } from '@/components/Icons';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

interface OutboxItem {
  id: string;
  channel: string;
  recipient: string;
  subject: string | null;
  status: string;
  attempts?: number;
  lastError?: string | null;
  scheduledAt: string;
  sentAt?: string | null;
}

interface OutboxStatus {
  provider: string;
  configured: boolean;
  emailFrom: string;
  counts: {
    pendingEmail: number;
    sentEmail: number;
    failedEmail: number;
    pendingZalo: number;
  };
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  SENT: {
    label: 'Đã gửi',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  PENDING: {
    label: 'Đang chờ',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  FAILED: {
    label: 'Lỗi gửi',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  SKIPPED_DUPLICATE: {
    label: 'Gộp trùng',
    cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  },
};

export default function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [outboxStatus, setOutboxStatus] = useState<OutboxStatus | null>(null);
  const [sweepResult, setSweepResult] = useState<any>(null);
  const [dispatchResult, setDispatchResult] = useState<any>(null);
  const [testEmail, setTestEmail] = useState('');
  const [testNotice, setTestNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const isAdmin = user ? canDo(user, 'admin_system').allowed : false;

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications?limit=100',
      );
      setItems(res.items);
      setUnreadCount(res.unreadCount);

      if (isAdmin) {
        Promise.all([
          apiFetch<OutboxItem[]>('/notifications/outbox'),
          apiFetch<OutboxStatus>('/notifications/outbox/status'),
        ])
          .then(([rows, st]) => {
            setOutbox(rows);
            setOutboxStatus(st);
          })
          .catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (user) {
      if (!testEmail && user.email) setTestEmail(user.email);
      load().catch(() => {});
    }
  }, [user, load]);

  const handleMarkAll = async () => {
    setBusy(true);
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleMarkOne = async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  };

  const handleRunSweep = async () => {
    setBusy(true);
    setDispatchResult(null);
    try {
      const res = await apiFetch('/notifications/run-sweep', { method: 'POST' });
      setSweepResult(res);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchOutbox = async (retryFailed = false) => {
    setBusy(true);
    setSweepResult(null);
    try {
      const res = await apiFetch('/notifications/outbox/dispatch', {
        method: 'POST',
        body: JSON.stringify({ forceNow: true, retryFailed }),
      });
      setDispatchResult(res);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail.trim()) return;
    setBusy(true);
    setTestNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; error?: string; recipient?: string }>(
        '/notifications/outbox/test-email',
        {
          method: 'POST',
          body: JSON.stringify({ to: testEmail.trim() }),
        },
      );
      setTestNotice(
        res.ok
          ? { ok: true, text: `Đã gửi email kiểm tra thành công tới ${res.recipient}.` }
          : { ok: false, text: res.error ?? 'Gửi email kiểm tra thất bại.' },
      );
      await load();
    } catch (err: any) {
      setTestNotice({ ok: false, text: err?.message ?? 'Gửi email kiểm tra thất bại.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <IconBell size={22} /> Trung tâm Thông báo &amp; Nhắc việc tự động (M10)
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Nhắc sắp hạn, quá hạn, quá 24h duyệt (Đ10.3), cập nhật 16h30, TTHC 02 ngày (Đ10.1), GP mỏ ≤ 6 tháng · Giờ im lặng 21h00–06h30
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleMarkAll}
              className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <IconCheck size={16} /> Đánh dấu tất cả đã đọc ({unreadCount})
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={handleRunSweep}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <IconClockZap size={16} />
              {busy ? 'Đang xử lý...' : 'Chạy quét nhắc việc ngay (TP)'}
            </button>
          )}
        </div>
      </div>

      {sweepResult && (
        <div className="p-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-xs sm:text-sm space-y-1">
          <div className="font-bold text-emerald-600 dark:text-emerald-400">
            Hoàn tất quét nhắc việc tự động
          </div>
          <div>
            Quá hạn: <strong>{sweepResult.overdue}</strong> · Sắp hạn: <strong>{sweepResult.dueSoon}</strong> · Quá 24h chờ duyệt: <strong>{sweepResult.approvalOver24h}</strong> · Chưa cập nhật 16h30: <strong>{sweepResult.quickUpdatePending}</strong> · GP mỏ ≤ 6 tháng: <strong>{sweepResult.expiringMines}</strong>
          </div>
          <div className="opacity-85">
            Đã tạo {sweepResult.totalNotificationsCreated} thông báo ứng dụng · Xếp hàng {sweepResult.outboxQueued} tin mới
            {sweepResult.outboxDeduplicated > 0
              ? ` (bỏ qua ${sweepResult.outboxDeduplicated} tin trùng trong ngày)`
              : ''}
            {sweepResult.dispatch?.providerConfigured
              ? ` · Resend đã gửi ngay ${sweepResult.dispatch.sent} email${sweepResult.dispatch.failed > 0 ? `, lỗi ${sweepResult.dispatch.failed}` : ''}`
              : ''}
            {sweepResult.quietHoursDeferred
              ? ` (đang trong giờ im lặng 21h00–06h30 → hẹn gửi lúc 06h30 sáng)`
              : ''}.
          </div>
        </div>
      )}

      {dispatchResult && (
        <div
          className={`p-4 rounded-2xl border text-xs sm:text-sm space-y-1.5 ${
            !dispatchResult.providerConfigured || dispatchResult.failed > 0
              ? 'border-amber-500/40 bg-amber-500/10'
              : 'border-emerald-500/40 bg-emerald-500/10'
          }`}
        >
          <div className="font-bold">{dispatchResult.message}</div>
          {dispatchResult.errors && dispatchResult.errors.length > 0 && (
            <ul className="list-disc pl-5 space-y-0.5 text-xs text-rose-700 dark:text-rose-300">
              {dispatchResult.errors.slice(0, 5).map((e: any) => (
                <li key={e.id}>
                  <strong>{e.recipient}</strong>: {e.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Personal Notifications */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="surface-card rounded-2xl">
            <LoadingState compact />
          </div>
        ) : items.length === 0 ? (
          <div
            className="surface-card rounded-2xl p-8 text-center text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            Bạn chưa có thông báo nào.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className="surface-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                borderLeft: n.isRead ? undefined : '4px solid var(--accent)',
                opacity: n.isRead ? 0.78 : 1,
              }}
            >
              <div className="space-y-0.5">
                <div className="font-semibold text-sm">{n.title}</div>
                <div className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {n.body}
                </div>
                <div className="text-xs opacity-60">
                  {new Date(n.createdAt).toLocaleString('vi-VN')}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.link && (
                  <Link
                    href={n.link}
                    onClick={() => !n.isRead && handleMarkOne(n.id)}
                    className="px-3 py-1.5 rounded-lg border text-xs font-semibold"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    Mở mục liên quan
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkOne(n.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold btn-accent cursor-pointer"
                  >
                    Đã đọc
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Admin Outbox Monitor (Resend Email & Zalo ZBS) */}
      {isAdmin && (
        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold">
                Hàng đợi kênh ngoài (Resend Email &amp; Zalo ZBS — không lộ nội dung hồ sơ)
              </h2>
              {outboxStatus && (
                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold border ${
                      outboxStatus.configured
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {outboxStatus.configured
                      ? `Resend API: Đã kết nối (${outboxStatus.emailFrom})`
                      : 'Resend API: Chưa cấu hình RESEND_API_KEY'}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    Email chờ gửi: <strong>{outboxStatus.counts.pendingEmail}</strong> · Đã gửi:{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {outboxStatus.counts.sentEmail}
                    </strong>{' '}
                    · Lỗi:{' '}
                    <strong className="text-rose-600 dark:text-rose-400">
                      {outboxStatus.counts.failedEmail}
                    </strong>{' '}
                    · Zalo ZBS chờ tích hợp: <strong>{outboxStatus.counts.pendingZalo}</strong>
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDispatchOutbox(false)}
                className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-60 transition-colors"
              >
                {busy ? 'Đang gửi...' : 'Gửi hàng đợi Email ngay'}
              </button>
              {outboxStatus && outboxStatus.counts.failedEmail > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDispatchOutbox(true)}
                  className="px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Gửi lại email lỗi ({outboxStatus.counts.failedEmail})
                </button>
              )}
            </div>
          </div>

          {outboxStatus && !outboxStatus.configured && (
            <div className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <IconAlert size={15} className="shrink-0 mt-0.5" />
              <span>
                Máy chủ API chưa được cấp khóa <code>RESEND_API_KEY</code>. Các email nhắc việc đang được lưu an toàn ở trạng thái <strong>Đang chờ</strong> và sẽ tự động gửi ngay sau khi cấu hình khóa Resend.
              </span>
            </div>
          )}

          {/* Quick test email form */}
          <form onSubmit={handleSendTest} className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Nhập email để gửi thử nghiệm..."
              className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border text-xs sm:text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            />
            <button
              type="submit"
              disabled={busy || !testEmail.trim()}
              className="px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              Gửi email thử nghiệm
            </button>
          </form>

          {testNotice && (
            <div
              className={`p-3 rounded-xl border text-xs sm:text-sm ${
                testNotice.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              }`}
            >
              {testNotice.text}
            </div>
          )}

          {outbox.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <th className="py-2.5 px-3">Kênh</th>
                    <th className="py-2.5 px-3">Người nhận</th>
                    <th className="py-2.5 px-3">Tiêu đề</th>
                    <th className="py-2.5 px-3">Trạng thái</th>
                    <th className="py-2.5 px-3">Lịch gửi / Thời điểm gửi</th>
                  </tr>
                </thead>
                <tbody>
                  {outbox.slice(0, 30).map((o) => {
                    const badge = STATUS_BADGE[o.status] ?? {
                      label: o.status,
                      cls: 'bg-slate-500/15 text-slate-600 border-slate-500/30',
                    };
                    return (
                      <tr
                        key={o.id}
                        className="border-b align-top"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                          {o.channel}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{o.recipient}</td>
                        <td className="py-2.5 px-3">
                          <div>{o.subject ?? '[Zalo ZBS mẫu chuẩn không lộ hồ sơ]'}</div>
                          {o.lastError && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5 break-words">
                              {o.lastError}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div>{new Date(o.scheduledAt).toLocaleString('vi-VN')}</div>
                          {o.sentAt && (
                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                              Đã gửi: {new Date(o.sentAt).toLocaleString('vi-VN')}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
