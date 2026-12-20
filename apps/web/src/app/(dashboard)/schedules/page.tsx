'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { LoadingState } from '@/components/LoadingState';
import {
  IconAlert,
  IconCheck,
  IconClockZap,
  IconPlus,
  IconPrinter,
  IconTrash,
  IconX,
} from '@/components/Icons';

interface ScheduleSlotItem {
  id: string;
  userId: string;
  dayOfWeek: number;
  slot: 'AM' | 'PM';
  startTime?: string | null;
  type: string;
  content: string;
  taskId: string | null;
  isModifiedAfterApproval: boolean;
  task: { id: string; code: string; title: string } | null;
}

interface WeekDayItem {
  dayOfWeek: number;
  dateKey: string;
  label: string;
  fullLabel?: string;
  shortLabel: string;
}

interface StaffItem {
  id: string;
  fullName: string;
  officialTitle: string;
  systemRole: string;
}

interface WeekResponse {
  todayDateKey?: string;
  weekStartDate: string;
  weekEndDate: string;
  days: WeekDayItem[];
  weekMeta: {
    isApproved: boolean;
    approvedAt: string | null;
    approvedBy: { id: string; fullName: string; officialTitle: string } | null;
    onBehalfOfTp: boolean;
  };
  staff: StaffItem[];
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

interface TypeStyle {
  label: string;
  shortLabel: string;
  cardClass: string;
  headerClass: string;
  bodyClass: string;
}

const TYPE_META: Record<string, TypeStyle> = {
  HOP: {
    label: 'Họp / Giao ban',
    shortLabel: 'Họp',
    cardClass:
      'bg-sky-50/95 border-sky-200/90 hover:border-sky-300 dark:bg-sky-500/15 dark:border-sky-400/30 dark:hover:border-sky-400/50',
    headerClass: 'text-blue-700 dark:text-sky-300',
    bodyClass: 'text-sky-950/90 dark:text-sky-100',
  },
  KIEM_TRA_THUC_DIA: {
    label: 'Kiểm tra thực địa',
    shortLabel: 'Thực địa',
    cardClass:
      'bg-emerald-50/95 border-emerald-200/90 hover:border-emerald-300 dark:bg-emerald-500/15 dark:border-emerald-400/30 dark:hover:border-emerald-400/50',
    headerClass: 'text-emerald-700 dark:text-emerald-300',
    bodyClass: 'text-emerald-950/90 dark:text-emerald-100',
  },
  CONG_TAC: {
    label: 'Công tác',
    shortLabel: 'Công tác',
    cardClass:
      'bg-indigo-50/95 border-indigo-200/90 hover:border-indigo-300 dark:bg-indigo-500/15 dark:border-indigo-400/30 dark:hover:border-indigo-400/50',
    headerClass: 'text-indigo-700 dark:text-indigo-300',
    bodyClass: 'text-indigo-950/90 dark:text-indigo-100',
  },
  TRUC_CO_QUAN: {
    label: 'Trực cơ quan',
    shortLabel: 'Trực CQ',
    cardClass:
      'bg-amber-50/95 border-amber-200/90 hover:border-amber-300 dark:bg-amber-500/15 dark:border-amber-400/30 dark:hover:border-amber-400/50',
    headerClass: 'text-amber-700 dark:text-amber-300',
    bodyClass: 'text-amber-950/90 dark:text-amber-100',
  },
  NGHI_PHEP: {
    label: 'Nghỉ phép',
    shortLabel: 'Nghỉ phép',
    cardClass:
      'bg-rose-50/95 border-rose-200/90 hover:border-rose-300 dark:bg-rose-500/15 dark:border-rose-400/30 dark:hover:border-rose-400/50',
    headerClass: 'text-rose-700 dark:text-rose-300',
    bodyClass: 'text-rose-950/90 dark:text-rose-100',
  },
  KHONG_CO_LICH: {
    label: 'Không có lịch (Tại phòng)',
    shortLabel: 'Tại phòng',
    cardClass:
      'bg-slate-100/85 border-slate-200/90 hover:border-slate-300 dark:bg-slate-800/70 dark:border-slate-700 dark:hover:border-slate-600',
    headerClass: 'text-slate-600 dark:text-slate-300',
    bodyClass: 'text-slate-700 dark:text-slate-300',
  },
};

const QUICK_START_TIMES = ['07:30', '08:00', '08:30', '09:30', '13:30', '14:00', '15:30'];

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatDayMonth(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

function getVietnamTodayKey(): string {
  const now = new Date();
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

function startMinutes(item: Pick<ScheduleSlotItem, 'startTime' | 'slot'>): number {
  if (item.startTime && /^\d{2}:\d{2}$/.test(item.startTime)) {
    const [h, m] = item.startTime.split(':').map(Number);
    return h * 60 + m;
  }
  return item.slot === 'AM' ? 8 * 60 : 14 * 60;
}

function deriveSlotFromTime(timeStr: string, fallback: 'AM' | 'PM'): 'AM' | 'PM' {
  if (/^\d{2}:\d{2}$/.test(timeStr)) {
    const hour = Number(timeStr.slice(0, 2));
    return hour < 12 ? 'AM' : 'PM';
  }
  return fallback;
}

interface EditorState {
  id: string | null;
  userId: string;
  dayOfWeek: number;
  slot: 'AM' | 'PM';
  startTime: string;
  type: string;
  content: string;
  taskId: string;
}

export default function SchedulesPage() {
  const { user } = useAuth();
  const [weekStart, setWeekStart] = useState<string>('');
  const [data, setData] = useState<WeekResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [dayInitializedForWeek, setDayInitializedForWeek] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditorState | null>(null);
  const dayTabRefs = React.useRef<Record<number, HTMLButtonElement | null>>({});

  const load = useCallback(async (targetWeek?: string) => {
    setLoadError(null);
    const qs = targetWeek ? `?weekStart=${targetWeek}` : '';
    const res = await apiFetch<WeekResponse>(`/schedules${qs}`);
    setData(res);
    setWeekStart(res.weekStartDate);
  }, []);

  useEffect(() => {
    load().catch((err: any) => {
      setLoadError(err?.message ?? 'Không thể tải lịch công tác tuần.');
    });
  }, [load]);

  const todayKey = data?.todayDateKey || getVietnamTodayKey();

  // Auto-select today's tab on mobile/tablet when viewing the current week
  useEffect(() => {
    if (!data || dayInitializedForWeek === data.weekStartDate) return;
    const todayMatch = data.days.find((d) => d.dateKey === todayKey);
    setSelectedDay(todayMatch ? todayMatch.dayOfWeek : 0);
    setDayInitializedForWeek(data.weekStartDate);
  }, [data, todayKey, dayInitializedForWeek]);

  // Keep the active day pill scrolled into view on mobile/tablet
  useEffect(() => {
    const el = dayTabRefs.current[selectedDay];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [selectedDay, data?.weekStartDate]);

  // Group slots by `${userId}_${dayOfWeek}` and sort chronologically (earlier startTime on top)
  const slotsByCell = useMemo(() => {
    const map = new Map<string, ScheduleSlotItem[]>();
    if (!data) return map;
    for (const s of data.slots) {
      const key = `${s.userId}_${s.dayOfWeek}`;
      const list = map.get(key) ?? [];
      list.push(s);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => startMinutes(a) - startMinutes(b));
    }
    return map;
  }, [data]);

  const canEditUser = (targetUserId: string) =>
    Boolean(user && data && ((targetUserId === user.id && data.canEditOwn) || data.canApprove));

  const openCreateModal = (targetUserId?: string, dayOfWeek?: number) => {
    if (!user || !data) return;
    const uid = targetUserId ?? user.id;
    if (!canEditUser(uid)) return;
    const todayMatch = data.days.find((d) => d.dateKey === todayKey);
    const defaultDay = dayOfWeek ?? (todayMatch ? todayMatch.dayOfWeek : 0);
    setModalError(null);
    setEditing({
      id: null,
      userId: uid,
      dayOfWeek: defaultDay,
      slot: 'AM',
      startTime: '08:00',
      type: 'HOP',
      content: '',
      taskId: '',
    });
  };

  const openEditModal = (item: ScheduleSlotItem) => {
    if (!canEditUser(item.userId)) return;
    setModalError(null);
    setEditing({
      id: item.id,
      userId: item.userId,
      dayOfWeek: item.dayOfWeek,
      slot: item.slot,
      startTime: item.startTime ?? (item.slot === 'AM' ? '08:00' : '14:00'),
      type: item.type,
      content: item.content,
      taskId: item.taskId ?? '',
    });
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !data) return;
    setBusy(true);
    setModalError(null);
    try {
      const derivedSlot = deriveSlotFromTime(editing.startTime, editing.slot);
      await apiFetch('/schedules/slot', {
        method: 'PUT',
        body: JSON.stringify({
          id: editing.id ?? undefined,
          createNew: !editing.id,
          userId: editing.userId,
          weekStartDate: data.weekStartDate,
          dayOfWeek: editing.dayOfWeek,
          slot: derivedSlot,
          startTime: editing.startTime || null,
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

  const handleDeleteSlot = async () => {
    if (!editing?.id || !data) return;
    setBusy(true);
    setModalError(null);
    try {
      await apiFetch(`/schedules/slot/${editing.id}`, {
        method: 'DELETE',
      });
      setModalError(null);
      setEditing(null);
      await load(data.weekStartDate);
    } catch (err: any) {
      setModalError(err?.message ?? 'Không thể xóa mục lịch công tác.');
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
    if (loadError && !data) {
      return (
        <div className="surface-card rounded-2xl p-6 text-center space-y-3">
          <div className="text-sm font-medium text-rose-600 dark:text-rose-400">{loadError}</div>
          <button
            type="button"
            onClick={() => load().catch((err: any) => setLoadError(err?.message ?? 'Không thể tải dữ liệu.'))}
            className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer"
          >
            Thử tải lại
          </button>
        </div>
      );
    }
    return <LoadingState />;
  }

  const missingWarnings = data.warnings.filter((w) => w.type === 'MISSING_DECLARATION');
  const leaveDueWarnings = data.warnings.filter((w) => w.type === 'LEAVE_WITH_DUE_TASK');

  // Build concise leave notice for the right side of the amber bar (matching prototype)
  const leaveNoticeText = (() => {
    if (leaveDueWarnings.length > 0) {
      return leaveDueWarnings.map((w) => w.message).join(' · ');
    }
    const leaveMap = new Map<string, Set<string>>();
    for (const s of data.slots) {
      if (s.type !== 'NGHI_PHEP') continue;
      const st = data.staff.find((u) => u.id === s.userId);
      const dayObj = data.days.find((d) => d.dayOfWeek === s.dayOfWeek);
      if (!st || !dayObj) continue;
      const set = leaveMap.get(st.fullName) ?? new Set<string>();
      set.add(dayObj.shortLabel);
      leaveMap.set(st.fullName, set);
    }
    if (leaveMap.size === 0) return null;
    return Array.from(leaveMap.entries())
      .map(([name, daysSet]) => `${name} nghỉ phép ${Array.from(daysSet).join('–')}`)
      .join(' · ');
  })();

  const isCurrentWeek = data.days.some((d) => d.dateKey === todayKey);
  const activeDayObj = data.days[selectedDay] ?? data.days[0];
  const dayHasEvents = (dayOfWeek: number) =>
    data.slots.some((s) => s.dayOfWeek === dayOfWeek);

  const renderEventCard = (item: ScheduleSlotItem, clickable: boolean) => {
    const meta = TYPE_META[item.type] ?? TYPE_META.CONG_TAC;
    const sessionLabel = item.slot === 'AM' ? 'Sáng' : 'Chiều';
    const timePrefix = item.startTime ? `${item.startTime} · ` : '';
    return (
      <button
        key={item.id}
        type="button"
        disabled={!clickable}
        onClick={(e) => {
          e.stopPropagation();
          if (clickable) openEditModal(item);
        }}
        className={`w-full text-left rounded-xl border px-2.5 py-2 transition-all ${meta.cardClass} ${
          clickable ? 'cursor-pointer hover:shadow-sm' : 'cursor-default'
        }`}
      >
        <div className="flex items-start justify-between gap-1.5">
          <div className={`text-[12px] font-bold leading-snug ${meta.headerClass}`}>
            {timePrefix}
            {sessionLabel} · {meta.shortLabel}
          </div>
          {item.isModifiedAfterApproval && (
            <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-bold leading-none tracking-wide">
              MỚI
            </span>
          )}
        </div>
        <div className={`text-[12.5px] leading-snug mt-1 break-words ${meta.bodyClass}`}>
          {item.content}
          {item.task && (
            <span className="ml-1 font-mono text-[11px] font-semibold opacity-80">
              ({item.task.code})
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-4 w-full">
      {/* 1. Executive Header matching prototype */}
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Lịch công tác tuần (Đủ 7 ngày)
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {data.deadlineNote}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Compact Week Switcher */}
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
              title="Tuần trước"
              className="px-2.5 py-2 cursor-pointer hover:opacity-75 font-semibold"
            >
              ‹
            </button>
            <span
              className="px-2.5 py-2 font-semibold border-x tabular-nums whitespace-nowrap"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {formatDayMonth(data.weekStartDate)} – {formatDayMonth(data.weekEndDate)}
            </span>
            <button
              type="button"
              onClick={() => load(shiftDateKey(weekStart, 7))}
              title="Tuần sau"
              className="px-2.5 py-2 cursor-pointer hover:opacity-75 font-semibold"
            >
              ›
            </button>
          </div>

          {!isCurrentWeek && (
            <button
              type="button"
              onClick={() => load()}
              className="px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent)',
              }}
            >
              Tuần này
            </button>
          )}

          {/* + Đăng ký lịch */}
          {(data.canEditOwn || data.canApprove) && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <IconPlus size={15} /> Đăng ký lịch
            </button>
          )}

          {/* ✓ Đã duyệt / Duyệt lịch tuần */}
          {data.canApprove ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleApproveWeek}
              title={
                data.weekMeta.isApproved && data.weekMeta.approvedBy
                  ? `Người duyệt: ${data.weekMeta.approvedBy.fullName} — Bấm để duyệt cập nhật`
                  : 'Phê duyệt lịch tuần cho cả Phòng'
              }
              className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 shadow-sm ${
                data.weekMeta.isApproved
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-amber-500 hover:bg-amber-600 text-white'
              }`}
            >
              <IconCheck size={15} />
              {data.weekMeta.isApproved ? 'Đã duyệt' : 'Duyệt lịch tuần'}
            </button>
          ) : (
            <span
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 ${
                data.weekMeta.isApproved
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
              }`}
            >
              {data.weekMeta.isApproved ? (
                <>
                  <IconCheck size={15} /> Đã duyệt
                </>
              ) : (
                'Chờ duyệt'
              )}
            </span>
          )}

          {/* PDF Print button */}
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <IconPrinter size={15} /> PDF
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block text-center mb-4">
        <div className="font-bold text-base">
          PHÒNG ĐỊA CHẤT VÀ KHOÁNG SẢN – SỞ CÔNG THƯƠNG TỈNH THANH HÓA
        </div>
        <div className="font-bold text-lg mt-1">
          LỊCH CÔNG TÁC TUẦN ({formatDayMonth(data.weekStartDate)} – {formatDayMonth(data.weekEndDate)})
        </div>
      </div>

      {/* 2. Single-Bar Reminder & Leave Notice Strip matching prototype */}
      <div className="rounded-xl border border-amber-200/90 bg-amber-50/90 dark:border-amber-500/30 dark:bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px] print:hidden">
        <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-200">
          <span className="inline-flex shrink-0 text-amber-700 dark:text-amber-300">
            <IconClockZap size={15} />
          </span>
          <span>
            <strong className="font-bold">Nhắc 16h30 Thứ 6 (Điều 13.1):</strong>{' '}
            {missingWarnings.length > 0 ? (
              <>
                Còn {missingWarnings.length} người chưa lập lịch tuần này (
                {missingWarnings
                  .slice(0, 4)
                  .map((w) => w.userName)
                  .join(', ')}
                {missingWarnings.length > 4 ? `, +${missingWarnings.length - 4}` : ''}).
              </>
            ) : (
              'Tất cả cán bộ đã lập lịch tuần này.'
            )}
          </span>
        </div>

        {leaveNoticeText && (
          <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-medium">
            <span className="inline-flex shrink-0">
              <IconAlert size={15} />
            </span>
            <span>{leaveNoticeText}</span>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-400/40 bg-red-500/10 text-red-600 dark:text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* 3. Desktop 7-Day Matrix (>= 1024px & Print) matching prototype + Today Highlight */}
      <div className="hidden lg:block print:block surface-card rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className="border-b"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <th className="py-3.5 px-4 w-[185px] text-xs font-bold text-slate-600 dark:text-slate-300">
                  Thành viên
                </th>
                {data.days.map((d) => {
                  const isToday = d.dateKey === todayKey;
                  const isWeekend = d.dayOfWeek >= 5;
                  const compactCol = isWeekend && !isToday && !dayHasEvents(d.dayOfWeek);
                  return (
                    <th
                      key={d.dayOfWeek}
                      className={`py-3 px-2.5 text-center border-l align-middle transition-colors ${
                        compactCol ? 'w-[88px]' : 'min-w-[148px]'
                      } ${
                        isToday
                          ? 'bg-blue-600/12 dark:bg-blue-500/20 border-t-[3px] border-t-blue-600 dark:border-t-blue-400 border-x border-x-blue-300/80 dark:border-x-blue-500/40'
                          : ''
                      }`}
                      style={{
                        borderLeftColor: isToday ? undefined : 'var(--border-subtle)',
                      }}
                    >
                      <div
                        className={`text-xs font-bold whitespace-nowrap ${
                          isToday
                            ? 'text-blue-700 dark:text-blue-200'
                            : isWeekend
                              ? 'text-blue-600 dark:text-blue-400'
                              : ''
                        }`}
                      >
                        {compactCol ? (
                          <>
                            <div>{d.label}</div>
                            <div className="mt-0.5">({formatDayMonth(d.dateKey)})</div>
                          </>
                        ) : (
                          <span>
                            {d.label} ({formatDayMonth(d.dateKey)})
                          </span>
                        )}
                      </div>
                      {isToday && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white tracking-wide">
                          Hôm nay
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {data.staff.map((st) => {
                const editableRow = canEditUser(st.id);
                return (
                  <tr
                    key={st.id}
                    className="border-b align-top"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="py-3.5 px-4">
                      <div className="text-[13.5px] font-bold leading-snug">
                        {st.fullName}
                      </div>
                      <div
                        className="text-xs mt-0.5 leading-snug"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {st.officialTitle}
                      </div>
                    </td>

                    {data.days.map((d) => {
                      const items = slotsByCell.get(`${st.id}_${d.dayOfWeek}`) ?? [];
                      const isToday = d.dateKey === todayKey;
                      return (
                        <td
                          key={d.dayOfWeek}
                          onClick={() => {
                            if (editableRow) openCreateModal(st.id, d.dayOfWeek);
                          }}
                          className={`group p-2 border-l align-top transition-colors ${
                            editableRow ? 'cursor-pointer' : ''
                          } ${
                            isToday
                              ? 'bg-blue-50/75 dark:bg-blue-500/[0.08] border-x border-x-blue-300/70 dark:border-x-blue-500/35'
                              : editableRow
                                ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                                : ''
                          }`}
                          style={{
                            borderLeftColor: isToday ? undefined : 'var(--border-subtle)',
                          }}
                        >
                          <div className="space-y-2 min-h-[54px]">
                            {items.map((item) => renderEventCard(item, editableRow))}

                            {editableRow && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openCreateModal(st.id, d.dayOfWeek);
                                }}
                                className={`print:hidden w-full py-1.5 rounded-lg border border-dashed text-[11px] font-medium transition-opacity cursor-pointer ${
                                  items.length === 0
                                    ? 'opacity-0 group-hover:opacity-100 min-h-[48px]'
                                    : 'opacity-0 group-hover:opacity-100'
                                }`}
                                style={{
                                  borderColor: isToday
                                    ? 'rgba(37, 99, 235, 0.45)'
                                    : 'var(--border-subtle)',
                                  color: isToday ? 'var(--accent)' : 'var(--text-muted)',
                                }}
                              >
                                + Thêm lịch
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Mobile & Tablet Day-by-Day View (with Today highlight & unclipped cards) */}
      <div className="lg:hidden print:hidden space-y-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {data.days.map((d) => {
            const active = selectedDay === d.dayOfWeek;
            const isToday = d.dateKey === todayKey;
            return (
              <button
                key={d.dayOfWeek}
                ref={(el) => {
                  dayTabRefs.current[d.dayOfWeek] = el;
                }}
                type="button"
                onClick={() => setSelectedDay(d.dayOfWeek)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border shrink-0 cursor-pointer flex items-center gap-1.5 transition-colors ${
                  isToday && !active
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-400'
                    : ''
                }`}
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                        borderColor: 'var(--accent)',
                      }
                    : isToday
                      ? undefined
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-secondary)',
                          borderColor: 'var(--border-subtle)',
                        }
                }
              >
                <span>
                  {d.label} ({formatDayMonth(d.dateKey)})
                </span>
                {isToday && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    Hôm nay
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5">
          {data.staff.map((st) => {
            const items = slotsByCell.get(`${st.id}_${activeDayObj.dayOfWeek}`) ?? [];
            const editableRow = canEditUser(st.id);
            const isToday = activeDayObj.dateKey === todayKey;
            return (
              <div
                key={st.id}
                className={`surface-card rounded-2xl p-3.5 space-y-2.5 ${
                  isToday ? 'ring-1 ring-blue-500/40' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">{st.fullName}</div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {st.officialTitle}
                    </div>
                  </div>
                  {editableRow && (
                    <button
                      type="button"
                      onClick={() => openCreateModal(st.id, activeDayObj.dayOfWeek)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer flex items-center gap-1"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--accent)',
                      }}
                    >
                      <IconPlus size={13} /> Thêm lịch
                    </button>
                  )}
                </div>

                {items.length > 0 ? (
                  <div className="space-y-2">
                    {items.map((item) => renderEventCard(item, editableRow))}
                  </div>
                ) : (
                  <div
                    className="text-xs italic py-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Chưa có lịch đăng ký trong ngày này.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Đăng ký / Chỉnh sửa lịch Modal (with Giờ bắt đầu + auto chronological order) */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="surface-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold">
                  {editing.id ? 'Chỉnh sửa lịch công tác' : 'Đăng ký lịch công tác'}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Công việc bắt đầu sớm hơn sẽ tự động xếp phía trên trong cùng ngày.
                  {data.weekMeta.isApproved
                    ? ' Sửa sau khi duyệt sẽ gắn nhãn MỚI & báo TP.'
                    : ''}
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

            <form onSubmit={handleSaveSlot} className="space-y-3.5">
              {/* Cán bộ & Ngày */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Cán bộ</label>
                  {data.canApprove ? (
                    <select
                      value={editing.userId}
                      onChange={(e) =>
                        setEditing((prev) =>
                          prev ? { ...prev, userId: e.target.value } : null,
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {data.staff.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.fullName} ({st.officialTitle})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div
                      className="px-3 py-2 rounded-xl border text-sm font-medium"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {data.staff.find((s) => s.id === editing.userId)?.fullName ??
                        user.fullName}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Ngày trong tuần
                  </label>
                  <select
                    value={editing.dayOfWeek}
                    onChange={(e) =>
                      setEditing((prev) =>
                        prev ? { ...prev, dayOfWeek: Number(e.target.value) } : null,
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {data.days.map((d) => (
                      <option key={d.dayOfWeek} value={d.dayOfWeek}>
                        {d.label} ({formatDayMonth(d.dateKey)})
                        {d.dateKey === todayKey ? ' · Hôm nay' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Giờ bắt đầu & Buổi */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Giờ bắt đầu
                  </label>
                  <input
                    type="time"
                    value={editing.startTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditing((prev) =>
                        prev
                          ? {
                              ...prev,
                              startTime: val,
                              slot: deriveSlotFromTime(val, prev.slot),
                            }
                          : null,
                      );
                    }}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Buổi</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['AM', 'PM'] as const).map((slotKey) => {
                      const active = editing.slot === slotKey;
                      return (
                        <button
                          key={slotKey}
                          type="button"
                          onClick={() =>
                            setEditing((prev) => {
                              if (!prev) return null;
                              const currentHour = /^\d{2}:\d{2}$/.test(prev.startTime)
                                ? Number(prev.startTime.slice(0, 2))
                                : null;
                              let nextTime = prev.startTime;
                              if (slotKey === 'AM' && (currentHour === null || currentHour >= 12)) {
                                nextTime = '08:00';
                              } else if (slotKey === 'PM' && (currentHour === null || currentHour < 12)) {
                                nextTime = '14:00';
                              }
                              return { ...prev, slot: slotKey, startTime: nextTime };
                            })
                          }
                          className="py-2 rounded-xl border text-sm font-semibold cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? 'var(--accent)'
                              : 'var(--bg-subtle)',
                            color: active
                              ? 'var(--accent-fg)'
                              : 'var(--text-secondary)',
                            borderColor: active
                              ? 'var(--accent)'
                              : 'var(--border-subtle)',
                          }}
                        >
                          {slotKey === 'AM' ? 'Sáng' : 'Chiều'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Quick Start-Time Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  Chọn nhanh:
                </span>
                {QUICK_START_TIMES.map((t) => {
                  const active = editing.startTime === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        setEditing((prev) =>
                          prev
                            ? {
                                ...prev,
                                startTime: t,
                                slot: deriveSlotFromTime(t, prev.slot),
                              }
                            : null,
                        )
                      }
                      className="px-2 py-0.5 rounded-lg border text-xs font-mono cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent-soft)'
                          : 'var(--bg-subtle)',
                        borderColor: active
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>

              {/* Loại lịch */}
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

              {/* Nội dung */}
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
                      : 'VD: Kiểm tra thực địa mỏ đất phục vụ dự án tại Nghi Sơn...'
                  }
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>

              {/* Gắn nhiệm vụ */}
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

              <div className="flex items-center justify-between gap-2 pt-2">
                <div>
                  {editing.id && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDeleteSlot}
                      className="px-3 py-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <IconTrash size={15} /> Xóa lịch
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModalError(null);
                      setEditing(null);
                    }}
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
                    {busy ? 'Đang lưu...' : editing.id ? 'Cập nhật lịch' : 'Lưu lịch'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
