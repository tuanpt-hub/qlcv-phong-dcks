'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import {
  IconAlert,
  IconCheck,
  IconPrinter,
  IconX,
} from '@/components/Icons';

interface ScheduleSlotItem {
  id: string;
  userId: string;
  dayOfWeek: number;
  slot: 'AM' | 'PM';
  type: string;
  content: string;
  taskId: string | null;
  isModifiedAfterApproval: boolean;
  task: { id: string; code: string; title: string } | null;
}

interface WeekResponse {
  weekStartDate: string;
  weekEndDate: string;
  days: Array<{
    dayOfWeek: number;
    dateKey: string;
    label: string;
    shortLabel: string;
  }>;
  weekMeta: {
    isApproved: boolean;
    approvedAt: string | null;
    approvedBy: { id: string; fullName: string; officialTitle: string } | null;
    onBehalfOfTp: boolean;
  };
  staff: Array<{
    id: string;
    fullName: string;
    officialTitle: string;
    systemRole: string;
  }>;
  slots: ScheduleSlotItem[];
  warnings: Array<{
    type: 'LEAVE_WITH_DUE_TASK' | 'MISSING_DECLARATION';
    userId: string;
    userName: string;
    message: string;
  }>;
  myActiveTasks: Array<{ id: string; code: string; title: string }>;
  canApprove: boolean;
  canEditOwn: boolean;
  deadlineNote: string;
}

const TYPE_META: Record<string, { label: string; color: string }> = {
  CONG_TAC: { label: 'Công tác', color: '#2563EB' },
  HOP: { label: 'Họp / Giao ban', color: '#7C3AED' },
  KIEM_TRA_THUC_DIA: { label: 'Kiểm tra thực địa', color: '#059669' },
  TRUC_CO_QUAN: { label: 'Trực cơ quan', color: '#0284C7' },
  NGHI_PHEP: { label: 'Nghỉ phép', color: '#DC2626' },
  KHONG_CO_LICH: { label: 'Không có lịch', color: '#64748B' },
};

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export default function SchedulesPage() {
  const { user } = useAuth();
  const [weekStart, setWeekStart] = useState<string>('');
  const [data, setData] = useState<WeekResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Slot editor modal state
  const [editing, setEditing] = useState<{
    userId: string;
    userName: string;
    dayOfWeek: number;
    dayLabel: string;
    slot: 'AM' | 'PM';
    type: string;
    content: string;
    taskId: string;
  } | null>(null);

  const load = useCallback(async (targetWeek?: string) => {
    const qs = targetWeek ? `?weekStart=${targetWeek}` : '';
    const res = await apiFetch<WeekResponse>(`/schedules${qs}`);
    setData(res);
    setWeekStart(res.weekStartDate);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const findSlot = (userId: string, dayOfWeek: number, slot: 'AM' | 'PM') =>
    data?.slots.find(
      (s) => s.userId === userId && s.dayOfWeek === dayOfWeek && s.slot === slot,
    );

  const openEditor = (
    userId: string,
    userName: string,
    dayOfWeek: number,
    dayLabel: string,
    slot: 'AM' | 'PM',
  ) => {
    if (!user || !data) return;
    const allowed =
      (userId === user.id && data.canEditOwn) || data.canApprove;
    if (!allowed) return;
    const existing = findSlot(userId, dayOfWeek, slot);
    setModalError(null);
    setEditing({
      userId,
      userName,
      dayOfWeek,
      dayLabel,
      slot,
      type: existing?.type ?? 'CONG_TAC',
      content: existing?.content ?? '',
      taskId: existing?.taskId ?? '',
    });
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !data) return;
    setBusy(true);
    setModalError(null);
    try {
      await apiFetch('/schedules/slot', {
        method: 'PUT',
        body: JSON.stringify({
          userId: editing.userId,
          weekStartDate: data.weekStartDate,
          dayOfWeek: editing.dayOfWeek,
          slot: editing.slot,
          type: editing.type,
          content: editing.content,
          taskId: editing.taskId || null,
        }),
      });
      setModalError(null);
      setEditing(null);
      await load(data.weekStartDate);
    } catch (err: any) {
      setModalError(err?.message ?? 'Không thể lưu lịch công tác.');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveWeek = async () => {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/schedules/approve', {
        method: 'POST',
        body: JSON.stringify({ weekStartDate: data.weekStartDate }),
      });
      await load(data.weekStartDate);
    } catch (err: any) {
      setError(err?.message ?? 'Không thể duyệt lịch tuần.');
    } finally {
      setBusy(false);
    }
  };

  if (!data || !user) {
    return (
      <div className="p-6 text-sm" style={{ color: 'var(--text-muted)' }}>
        Đang tải lịch công tác tuần...
      </div>
    );
  }

  const leaveWarnings = data.warnings.filter((w) => w.type === 'LEAVE_WITH_DUE_TASK');
  const activeDayObj = data.days[selectedDay] ?? data.days[0];

  return (
    <div className="space-y-4 w-full">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">
            Lịch công tác tuần (Đủ 7 ngày T2–CN)
          </h1>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
            {data.deadlineNote}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center rounded-xl border overflow-hidden text-xs sm:text-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => load(shiftDateKey(weekStart, -7))}
              className="px-3 py-2 cursor-pointer hover:opacity-80"
            >
              Tuần trước
            </button>
            <span
              className="px-3 py-2 font-semibold border-x"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {data.weekStartDate} → {data.weekEndDate}
            </span>
            <button
              type="button"
              onClick={() => load(shiftDateKey(weekStart, 7))}
              className="px-3 py-2 cursor-pointer hover:opacity-80"
            >
              Tuần sau
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <IconPrinter size={16} /> In / PDF niêm yết
          </button>

          {data.canApprove && (
            <button
              type="button"
              disabled={busy}
              onClick={handleApproveWeek}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <IconCheck size={16} />
              {data.weekMeta.isApproved ? 'Duyệt lại lịch tuần' : 'Duyệt lịch tuần'}
            </button>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block text-center mb-4">
        <div className="font-bold text-base">
          PHÒNG ĐỊA CHẤT VÀ KHOÁNG SẢN – SỞ CÔNG THƯƠNG TỈNH THANH HÓA
        </div>
        <div className="font-bold text-lg mt-1">
          LỊCH CÔNG TÁC TUẦN ({data.weekStartDate} đến {data.weekEndDate})
        </div>
      </div>

      {/* Approval Status & Warnings */}
      <div className="flex flex-wrap items-center justify-between gap-2 surface-card rounded-2xl px-4 py-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-0.5 rounded-full font-semibold text-xs ${
              data.weekMeta.isApproved
                ? 'bg-emerald-500/15 text-emerald-500'
                : 'bg-amber-500/15 text-amber-500'
            }`}
          >
            {data.weekMeta.isApproved ? 'Đã phê duyệt' : 'Chưa duyệt tuần'}
          </span>
          {data.weekMeta.isApproved && data.weekMeta.approvedBy && (
            <span style={{ color: 'var(--text-muted)' }}>
              Người duyệt: <strong>{data.weekMeta.approvedBy.fullName}</strong>
              {data.weekMeta.onBehalfOfTp ? ' (Điều hành thay Trưởng phòng)' : ''}
            </span>
          )}
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Bấm vào ô lịch của bạn để đăng ký / khai báo &ldquo;Không có lịch&rdquo;. Sửa sau khi duyệt sẽ gắn nhãn <strong>MỚI</strong>.
        </span>
      </div>

      {leaveWarnings.length > 0 && (
        <div className="p-3.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 space-y-1">
          <div className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
            <IconAlert size={15} /> Cảnh báo nghỉ phép có nhiệm vụ sắp đến hạn
          </div>
          {leaveWarnings.map((w, i) => (
            <div key={i} className="text-xs sm:text-sm">
              • {w.message}
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl border border-red-400/40 bg-red-500/10 text-red-500 text-sm">
          {error}
        </div>
      )}

      {/* Desktop 7-Day Matrix (>= 1024px & Print) */}
      <div className="hidden lg:block print:block surface-card rounded-2xl overflow-hidden">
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
                <th className="py-3 px-3 w-[160px] font-bold">Cán bộ</th>
                {data.days.map((d) => (
                  <th
                    key={d.dayOfWeek}
                    className="py-3 px-2 font-bold border-l text-center"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div>{d.label}</div>
                    <div className="font-normal opacity-70">{d.dateKey.slice(5)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.staff.map((st) => (
                <tr
                  key={st.id}
                  className="border-b align-top"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <td className="py-2.5 px-3 font-semibold">
                    <div>{st.fullName}</div>
                    <div className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                      {st.officialTitle}
                    </div>
                  </td>
                  {data.days.map((d) => {
                    const am = findSlot(st.id, d.dayOfWeek, 'AM');
                    const pm = findSlot(st.id, d.dayOfWeek, 'PM');
                    const canClick =
                      (st.id === user.id && data.canEditOwn) || data.canApprove;
                    return (
                      <td
                        key={d.dayOfWeek}
                        className="p-1.5 border-l space-y-1.5 min-w-[130px]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        {(['AM', 'PM'] as const).map((slotKey) => {
                          const item = slotKey === 'AM' ? am : pm;
                          const tMeta = item ? TYPE_META[item.type] : null;
                          return (
                            <button
                              key={slotKey}
                              type="button"
                              disabled={!canClick}
                              onClick={() =>
                                openEditor(st.id, st.fullName, d.dayOfWeek, d.label, slotKey)
                              }
                              className={`w-full text-left p-1.5 rounded-lg border text-[12px] transition-colors ${
                                canClick ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                              }`}
                              style={{
                                backgroundColor: item ? 'var(--bg-subtle)' : 'transparent',
                                borderColor: item
                                  ? (tMeta?.color ?? 'var(--border-subtle)')
                                  : 'var(--border-subtle)',
                              }}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold opacity-70">
                                  {slotKey === 'AM' ? 'Sáng' : 'Chiều'}
                                </span>
                                {item?.isModifiedAfterApproval && (
                                  <span className="px-1.5 py-0.2 rounded bg-red-500 text-white text-[10px] font-bold">
                                    MỚI
                                  </span>
                                )}
                              </div>
                              {item ? (
                                <div className="mt-0.5 leading-snug">
                                  <span
                                    className="font-semibold"
                                    style={{ color: tMeta?.color }}
                                  >
                                    {tMeta?.label}:{' '}
                                  </span>
                                  <span>{item.content}</span>
                                </div>
                              ) : (
                                <div className="opacity-40 italic mt-0.5">
                                  {canClick ? '+ Đăng ký' : '—'}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile & Tablet Day-by-Day Selector (PRD Section 5) */}
      <div className="lg:hidden print:hidden space-y-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {data.days.map((d) => {
            const active = selectedDay === d.dayOfWeek;
            return (
              <button
                key={d.dayOfWeek}
                type="button"
                onClick={() => setSelectedDay(d.dayOfWeek)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold border shrink-0 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                {d.shortLabel} ({d.dateKey.slice(8)}/{d.dateKey.slice(5, 7)})
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5">
          {data.staff.map((st) => {
            const am = findSlot(st.id, activeDayObj.dayOfWeek, 'AM');
            const pm = findSlot(st.id, activeDayObj.dayOfWeek, 'PM');
            const canClick =
              (st.id === user.id && data.canEditOwn) || data.canApprove;
            return (
              <div key={st.id} className="surface-card rounded-2xl p-3.5 space-y-2">
                <div className="font-semibold text-sm">
                  {st.fullName}{' '}
                  <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                    ({st.officialTitle})
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(['AM', 'PM'] as const).map((slotKey) => {
                    const item = slotKey === 'AM' ? am : pm;
                    const tMeta = item ? TYPE_META[item.type] : null;
                    return (
                      <button
                        key={slotKey}
                        type="button"
                        disabled={!canClick}
                        onClick={() =>
                          openEditor(
                            st.id,
                            st.fullName,
                            activeDayObj.dayOfWeek,
                            activeDayObj.label,
                            slotKey,
                          )
                        }
                        className="text-left p-2.5 rounded-xl border text-xs sm:text-sm"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: item
                            ? (tMeta?.color ?? 'var(--border-subtle)')
                            : 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between font-bold mb-0.5">
                          <span>{slotKey === 'AM' ? 'Buổi Sáng' : 'Buổi Chiều'}</span>
                          {item?.isModifiedAfterApproval && (
                            <span className="px-1.5 rounded bg-red-500 text-white text-[11px]">
                              MỚI
                            </span>
                          )}
                        </div>
                        {item ? (
                          <div>
                            <strong style={{ color: tMeta?.color }}>
                              {tMeta?.label}:{' '}
                            </strong>
                            {item.content}
                          </div>
                        ) : (
                          <div className="opacity-50 italic">
                            {canClick ? 'Chạm để đăng ký lịch' : 'Chưa đăng ký'}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Slot Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="surface-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  Đăng ký lịch: {editing.userName}
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {editing.dayLabel} · {editing.slot === 'AM' ? 'Buổi Sáng' : 'Buổi Chiều'}
                  {data.weekMeta.isApproved ? ' (Sẽ gắn nhãn MỚI & báo Trưởng phòng)' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setEditing(null);
                }}
                className="p-1.5 rounded-lg cursor-pointer"
              >
                <IconX size={18} />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start justify-between gap-2"
              >
                <span className="font-medium break-words">{modalError}</span>
                <button
                  type="button"
                  onClick={() => setModalError(null)}
                  className="p-0.5 cursor-pointer shrink-0"
                >
                  <IconX size={15} />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveSlot} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Loại lịch</label>
                <select
                  value={editing.type}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, type: e.target.value } : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {Object.entries(TYPE_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Nội dung / Địa điểm công tác
                </label>
                <textarea
                  rows={3}
                  value={editing.content}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, content: e.target.value } : null,
                    )
                  }
                  required={editing.type !== 'KHONG_CO_LICH'}
                  placeholder={
                    editing.type === 'KHONG_CO_LICH'
                      ? 'Mặc định: Làm việc tại Phòng (không có lịch ngoài cơ quan)'
                      : 'VD: Kiểm tra thực địa mỏ đất xã Trường Lâm, Nghi Sơn...'
                  }
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>

              {data.myActiveTasks.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Gắn nhiệm vụ liên quan (tùy chọn)
                  </label>
                  <select
                    value={editing.taskId}
                    onChange={(e) =>
                      setEditing((prev) =>
                        prev ? { ...prev, taskId: e.target.value } : null,
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <option value="">— Không gắn nhiệm vụ —</option>
                    {data.myActiveTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Đang lưu...' : 'Lưu lịch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
