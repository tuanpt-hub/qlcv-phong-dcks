'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  canDo,
  TaskVisualState,
  toVietnamDateKey,
  VISUAL_STATE_META,
} from '@qlcv/shared';
import { apiFetch, resolveAvatarUrl, StaffMember, TaskItem, TeamItem } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useTheme } from '@/components/ThemeProvider';
import { TaskDetailDrawer } from '@/components/TaskDetailDrawer';
import { TaskModal } from '@/components/TaskModal';
import { LoadingState } from '@/components/LoadingState';
import { getInitials } from '@/components/AccountProfileModal';
import {
  IconAlert,
  IconCalendar,
  IconCheck,
  IconClockZap,
  IconLayers,
  IconPlus,
  IconUpload,
} from '@/components/Icons';

interface DashboardScheduleDay {
  dayOfWeek: number;
  dateKey: string;
  dayNumber: number;
  items: Array<{
    id: string;
    dayOfWeek: number;
    slot: 'AM' | 'PM';
    startTime?: string | null;
    type: string;
    content: string;
    userName: string;
  }>;
}

interface DashboardData {
  totalVisible: number;
  totalActive: number;
  stateCounts: Record<TaskVisualState, number>;
  quickUpdateCounts: { GREEN: number; YELLOW: number; RED: number };
  pendingApprovalCount: number;
  pendingApprovals: TaskItem[];
  urgentTasks: TaskItem[];
  onTimeRatePct: number;
  blockerCount: number;
  expiringMinesSummary: {
    count: number;
    expiredCount: number;
    expiringSoonCount: number;
    topLabels: string[];
  };
  teamProgress: Array<{
    id: string;
    name: string;
    type: string;
    progressPct: number;
    taskCount: number;
  }>;
  weeklySchedule: {
    weekStartDate: string;
    todayKey: string;
    registeredStaffCount: number;
    totalStaffCount: number;
    days: DashboardScheduleDay[];
  };
  staffWorkload: Array<{
    id: string;
    fullName: string;
    officialTitle: string;
    avatarUrl?: string | null;
    activeCount: number;
    overdueCount: number;
    dueSoonCount: number;
    onTrackCount: number;
  }>;
  activity7Days: Array<{
    label: string;
    dateKey: string;
    completed: number;
    updated: number;
    assigned: number;
  }>;
  kanban: {
    inProgress: TaskItem[];
    paused: TaskItem[];
    waitingApproval: TaskItem[];
    completed: TaskItem[];
  };
}

const AVATAR_PALETTE = [
  '#2563EB', // blue
  '#7C3AED', // violet
  '#0D9488', // teal
  '#059669', // emerald
  '#D97706', // amber
  '#E11D48', // rose
  '#4F46E5', // indigo
  '#0284C7', // sky
];

const TEAM_BAR_PALETTE = [
  { bg: '#2563EB', soft: 'rgba(37,99,235,0.12)', text: '#2563EB' },
  { bg: '#0EA5E9', soft: 'rgba(14,165,233,0.12)', text: '#0284C7' },
  { bg: '#6366F1', soft: 'rgba(99,102,241,0.12)', text: '#4F46E5' },
  { bg: '#F59E0B', soft: 'rgba(245,158,11,0.14)', text: '#D97706' },
  { bg: '#10B981', soft: 'rgba(16,185,129,0.12)', text: '#059669' },
  { bg: '#14B8A6', soft: 'rgba(20,184,166,0.12)', text: '#0D9488' },
];

const DAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function getColorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function getTeamMonogram(name: string): string {
  const cleaned = name.replace(/^Tổ\s*(\d+\s*[-–:]\s*)?/i, '').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase() || 'TỔ';
}

function formatVnDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

function getGreeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      hour12: false,
    }).format(new Date()),
  );
  if (hour < 12) return 'Chào buổi sáng';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedScheduleDay, setSelectedScheduleDay] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const res = await apiFetch<DashboardData>('/views/dashboard');
    setData(res);
    setSelectedScheduleDay((prev) => {
      if (prev !== null) return prev;
      const todayIdx = res.weeklySchedule.days.findIndex(
        (d) => d.dateKey === res.weeklySchedule.todayKey,
      );
      return todayIdx >= 0 ? todayIdx : 0;
    });
  }, []);

  useEffect(() => {
    load().catch((err: any) => {
      setLoadError(err?.message ?? 'Không thể tải dữ liệu Bảng điều hành.');
    });
  }, [load]);

  useEffect(() => {
    Promise.all([
      apiFetch<StaffMember[]>('/users'),
      apiFetch<TeamItem[]>('/teams'),
    ])
      .then(([u, t]) => {
        setStaff(u);
        setTeams(t);
      })
      .catch(() => {});
  }, []);

  const canCreate = user
    ? canDo(user, 'assign_any').allowed ||
      user.ledTeamIds.length > 0 ||
      canDo(user, 'self_create_task').allowed
    : false;
  const canImportEoffice = user ? canDo(user, 'import_eoffice').allowed : false;

  // Month range label e.g. 01/12 - 31/12/2026
  const { todayVnStr, monthRangeLabel, currentYear } = useMemo(() => {
    const todayKey = data?.weeklySchedule.todayKey ?? toVietnamDateKey(new Date());
    const [y, m] = todayKey.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    return {
      todayVnStr: formatVnDate(todayKey),
      monthRangeLabel: `01/${mm} – ${String(lastDay).padStart(2, '0')}/${mm}/${y}`,
      currentYear: y,
    };
  }, [data?.weeklySchedule.todayKey]);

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

  // Computed KPI numbers matching prototype structure
  const inProgressCount =
    data.stateCounts.ON_TRACK +
    data.stateCounts.DUE_SOON +
    data.stateCounts.OVERDUE +
    data.stateCounts.PAUSED;
  const completedCount = data.stateCounts.COMPLETED;
  const dueSoonAndOverdue = data.stateCounts.DUE_SOON + data.stateCounts.OVERDUE;
  const waitingTotal = data.stateCounts.WAIT_TT + data.stateCounts.WAIT_TP;

  // Donut Chart geometry
  const donutTotal = Math.max(1, inProgressCount + waitingTotal + completedCount);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const segInProgress = (inProgressCount / donutTotal) * circumference;
  const segWaiting = (waitingTotal / donutTotal) * circumference;
  const segCompleted = (completedCount / donutTotal) * circumference;

  // Selected schedule day
  const activeDayIdx = selectedScheduleDay ?? 0;
  const activeScheduleDay =
    data.weeklySchedule.days[activeDayIdx] ?? data.weeklySchedule.days[0];
  // If selected day has no items, also surface upcoming items from the week cleanly
  const previewScheduleItems =
    activeScheduleDay?.items.length > 0
      ? activeScheduleDay.items
      : data.weeklySchedule.days.flatMap((d) => d.items).slice(0, 3);

  // 7-Day Activity Chart max scale
  const maxActivity = Math.max(
    4,
    ...data.activity7Days.map((d) => d.completed + d.updated + d.assigned),
  );

  // Urgent alert cards (2 task cards + 1 CSDL Mỏ card)
  const alertTasks = data.urgentTasks.slice(0, 2);

  const renderKanbanCard = (t: TaskItem) => {
    const meta = VISUAL_STATE_META[t.visualState];
    const ownerColor = getColorForId(t.ownerId);
    let badgeText = meta.label;
    const daysRem = t.daysRemaining ?? 0;
    if (t.visualState === 'OVERDUE') {
      badgeText = `Quá hạn ${Math.abs(daysRem)}d`;
    } else if (t.visualState === 'DUE_SOON') {
      badgeText = daysRem === 0 ? 'Hạn hôm nay' : `Còn ${daysRem} ngày`;
    } else if (t.visualState === 'ON_TRACK') {
      badgeText = `Trong hạn (${Math.max(0, daysRem)}d)`;
    }

    return (
      <button
        key={t.id}
        type="button"
        onClick={() => setSelectedTask(t)}
        className="w-full text-left p-3.5 rounded-xl border transition-all hover:shadow-sm cursor-pointer space-y-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
            {t.code}
          </span>
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-md border shrink-0"
            style={{
              backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
              color: theme === 'dark' ? meta.darkText : meta.lightText,
              borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
            }}
          >
            {badgeText}
          </span>
        </div>

        <div className="text-xs sm:text-[13px] font-semibold leading-snug line-clamp-2" title={t.title}>
          {t.title}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
            <IconCalendar size={12} /> {formatVnDate(toVietnamDateKey(t.dueDate))}
          </span>
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
            style={{ backgroundColor: ownerColor }}
            title={`Chủ trì: ${t.owner.fullName}`}
          >
            {getInitials(t.owner.fullName)}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5 w-full">
      {/* 1. Greeting Header & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            {getGreeting()}, {user.fullName}
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Tổng quan hồ sơ TTHC, văn bản điều hành và các tổ công tác hôm nay ({todayVnStr}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <IconCalendar size={14} />
            <span>{monthRangeLabel}</span>
          </div>

          {canImportEoffice && (
            <Link
              href="/eoffice-import"
              className="px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:opacity-90"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent)',
              }}
            >
              <IconUpload size={15} /> Nhập eOffice
            </Link>
          )}

          {user.systemRole !== 'LDS' && (
            <Link
              href="/quick-update"
              className="px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:opacity-90"
            >
              <IconClockZap size={15} /> Cập nhật 16h30
            </Link>
          )}

          {canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer"
            >
              <IconPlus size={15} /> Tạo nhiệm vụ
            </button>
          )}
        </div>
      </div>

      {/* 2. 4 Executive KPI Cards (Matching Prototype 2x2 / 4-col with circular icon badges) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <Link
          href="/tasks"
          className="surface-card rounded-2xl p-4 flex items-center gap-3.5 hover:shadow-sm transition-shadow"
        >
          <div className="w-11 h-11 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
            <IconLayers size={20} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Đang xử lý
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold leading-none">{inProgressCount}</span>
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                {data.stateCounts.PAUSED} dừng
              </span>
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              Tổng {data.totalVisible} nhiệm vụ
            </div>
          </div>
        </Link>

        <Link
          href="/tasks?visualState=COMPLETED"
          className="surface-card rounded-2xl p-4 flex items-center gap-3.5 hover:shadow-sm transition-shadow"
        >
          <div className="w-11 h-11 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <IconCheck size={20} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Đã hoàn thành
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold leading-none">{completedCount}</span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                ↑ {data.onTimeRatePct}%
              </span>
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              Lũy kế năm {currentYear}
            </div>
          </div>
        </Link>

        <Link
          href="/tasks?visualState=OVERDUE"
          className="surface-card rounded-2xl p-4 flex items-center gap-3.5 hover:shadow-sm transition-shadow"
        >
          <div className="w-11 h-11 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
            <IconClockZap size={20} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Sắp &amp; Quá hạn
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold leading-none">{dueSoonAndOverdue}</span>
              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {data.stateCounts.OVERDUE} trễ
              </span>
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              {data.stateCounts.DUE_SOON} việc ≤ 3 ngày
            </div>
          </div>
        </Link>

        <Link
          href="/tasks?visualState=WAIT_TP"
          className="surface-card rounded-2xl p-4 flex items-center gap-3.5 hover:shadow-sm transition-shadow"
        >
          <div className="w-11 h-11 rounded-full bg-violet-600 text-white flex items-center justify-center shrink-0">
            <IconCheck size={20} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Chờ xác nhận
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold leading-none">{waitingTotal}</span>
              <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                {data.stateCounts.WAIT_TP} chờ TP
              </span>
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              {data.stateCounts.WAIT_TT} chờ Tổ trưởng
            </div>
          </div>
        </Link>
      </div>

      {/* 3. Urgent Attention Strip: Cần Lãnh đạo phòng xử lý ngay */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
            <h2 className="text-sm font-bold">Cần Lãnh đạo phòng xử lý ngay</h2>
          </div>
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            {data.blockerCount} vướng mắc · {data.stateCounts.OVERDUE} quá hạn ·{' '}
            {data.expiringMinesSummary.count} mỏ
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {alertTasks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTask(t)}
              className="text-left p-3.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.06] dark:bg-rose-500/10 hover:bg-rose-500/[0.1] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {t.code} · {t.hasBlocker ? 'Vướng mắc' : t.visualState === 'OVERDUE' ? 'Quá hạn' : 'Sắp hạn'}
                </span>
                <span
                  className="lg:truncate text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                  title={t.owner.fullName}
                >
                  {t.owner.fullName}
                </span>
              </div>
              <div className="text-xs sm:text-[13px] font-bold leading-snug lg:line-clamp-2" title={t.title}>
                {t.title}
              </div>
              <div
                className="text-[11px] text-rose-600 dark:text-rose-300 flex items-start gap-1 lg:line-clamp-2"
                title={
                  t.hasBlocker && t.blockerNote
                    ? t.blockerNote
                    : `Hạn hoàn thành: ${formatVnDate(toVietnamDateKey(t.dueDate))} · Tiến độ ${t.progressPct}%`
                }
              >
                <IconAlert size={13} className="shrink-0 mt-0.5" />
                <span>
                  {t.hasBlocker && t.blockerNote
                    ? t.blockerNote
                    : `Hạn hoàn thành: ${formatVnDate(toVietnamDateKey(t.dueDate))} · Tiến độ ${t.progressPct}%`}
                </span>
              </div>
            </button>
          ))}

          {alertTasks.length === 0 && (
            <div
              className="md:col-span-2 p-4 rounded-xl border text-xs sm:text-sm flex items-center gap-2"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <IconCheck size={16} className="text-emerald-500 shrink-0" />
              Hiện không có nhiệm vụ quá hạn hoặc báo vướng mắc trong phạm vi phụ trách.
            </div>
          )}

          {/* CSDL Mỏ · Cảnh báo GP card */}
          <Link
            href="/mines?expiryFilter=EXPIRING_OR_EXPIRED"
            className="text-left p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] dark:bg-amber-500/10 hover:bg-amber-500/[0.14] transition-colors flex flex-col justify-between gap-1.5"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-700 dark:text-amber-300">
                  CSDL Mỏ · Cảnh báo GP
                </span>
                <span className="font-bold text-amber-700 dark:text-amber-300">
                  {data.expiringMinesSummary.count} mỏ
                </span>
              </div>
              <div
                className="text-xs sm:text-[13px] font-bold leading-snug lg:line-clamp-2"
                title={
                  data.expiringMinesSummary.topLabels.length > 0
                    ? data.expiringMinesSummary.topLabels.join(' & ')
                    : 'Tất cả giấy phép mỏ đang còn thời hạn dài'
                }
              >
                {data.expiringMinesSummary.topLabels.length > 0
                  ? data.expiringMinesSummary.topLabels.join(' & ')
                  : 'Tất cả giấy phép mỏ đang còn thời hạn dài'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {data.expiringMinesSummary.expiredCount} đã hết hạn ·{' '}
                {data.expiringMinesSummary.expiringSoonCount} sắp hết hạn ≤ 6 tháng
              </div>
            </div>
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 pt-0.5">
              Bấm rà soát &amp; tạo nhanh nhiệm vụ →
            </div>
          </Link>
        </div>
      </div>

      {/* 4. Middle 3-Column Row: Team Progress + Donut Overview + Weekly Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 4A: Tiến độ các Tổ công tác */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Tiến độ các Tổ công tác</h2>
            <Link href="/teams" className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              Xem tất cả →
            </Link>
          </div>

          <div className="space-y-3 flex-1">
            {data.teamProgress.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                Chưa có Tổ công tác nào trong phạm vi hiển thị.
              </p>
            ) : (
              data.teamProgress.slice(0, 6).map((team, idx) => {
                const pal = TEAM_BAR_PALETTE[idx % TEAM_BAR_PALETTE.length];
                return (
                  <Link
                    key={team.id}
                    href="/teams"
                    className="flex items-center gap-3 group"
                  >
                    <span
                      className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-[11px] font-bold"
                      style={{ backgroundColor: pal.soft, color: pal.text }}
                    >
                      {getTeamMonogram(team.name)}
                    </span>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <span className="font-semibold lg:truncate group-hover:underline" title={team.name}>
                          {team.name}
                        </span>
                        <span className="font-bold shrink-0 tabular-nums">{team.progressPct}%</span>
                      </div>
                      <div
                        className="h-1.5 w-full rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-subtle)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(4, team.progressPct))}%`,
                            backgroundColor: pal.bg,
                          }}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>

        {/* 4B: Tổng quan nhiệm vụ (Donut Chart) */}
        <div className="lg:col-span-3 surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <h2 className="text-sm font-bold">Tổng quan nhiệm vụ</h2>

          <div className="flex items-center justify-center my-4">
            <div className="relative w-36 h-36">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="var(--bg-subtle)"
                  strokeWidth="16"
                />
                {inProgressCount > 0 && (
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="16"
                    strokeDasharray={`${segInProgress} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {waitingTotal > 0 && (
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="16"
                    strokeDasharray={`${segWaiting} ${circumference}`}
                    strokeDashoffset={-segInProgress}
                  />
                )}
                {completedCount > 0 && (
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="16"
                    strokeDasharray={`${segCompleted} ${circumference}`}
                    strokeDashoffset={-(segInProgress + segWaiting)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold leading-none">{data.totalVisible}</span>
                <span className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  Nhiệm vụ
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Đang xử lý
              </span>
              <span className="font-bold tabular-nums">{inProgressCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-500" /> Chờ xác nhận
              </span>
              <span className="font-bold tabular-nums">{waitingTotal}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Hoàn thành
              </span>
              <span className="font-bold tabular-nums">{completedCount}</span>
            </div>
          </div>
        </div>

        {/* 4C: Lịch công tác tuần này */}
        <div className="lg:col-span-4 surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Lịch công tác tuần này</h2>
            <Link href="/schedules" className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              Xem đủ 7 ngày →
            </Link>
          </div>

          {/* 7-day strip */}
          <div className="grid grid-cols-7 gap-1">
            {data.weeklySchedule.days.map((d) => {
              const isSelected = d.dayOfWeek === activeDayIdx;
              const isToday = d.dateKey === data.weeklySchedule.todayKey;
              return (
                <button
                  key={d.dateKey}
                  type="button"
                  onClick={() => setSelectedScheduleDay(d.dayOfWeek)}
                  className="flex flex-col items-center justify-center py-1.5 rounded-xl text-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--accent)'
                      : isToday
                        ? 'var(--accent-soft)'
                        : 'transparent',
                    color: isSelected
                      ? 'var(--accent-fg)'
                      : isToday
                        ? 'var(--accent)'
                        : 'var(--text-secondary)',
                  }}
                >
                  <span className="text-[10px] font-medium opacity-80">
                    {DAY_SHORT[d.dayOfWeek]}
                  </span>
                  <span className="font-bold text-xs mt-0.5">{d.dayNumber}</span>
                </button>
              );
            })}
          </div>

          {/* Schedule preview items */}
          <div className="space-y-2 flex-1">
            {previewScheduleItems.length === 0 ? (
              <div
                className="p-3 rounded-xl text-xs text-center"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
              >
                Chưa có lịch công tác ngoài cơ quan trong tuần này.
              </div>
            ) : (
              previewScheduleItems.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl border text-xs space-y-0.5"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                    <span className="truncate" title={item.content}>
                      {item.content}
                    </span>
                  </div>
                  <div className="text-[11px] pl-3" style={{ color: 'var(--text-muted)' }}>
                    {DAY_SHORT[item.dayOfWeek]}
                    {item.startTime ? ` · ${item.startTime}` : ''} ·{' '}
                    {item.slot === 'AM' ? 'Sáng' : 'Chiều'} · {item.userName}
                  </div>
                </div>
              ))
            )}
          </div>

          <div
            className="pt-2.5 border-t flex items-center justify-between text-[11px]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span className="text-amber-600 dark:text-amber-400 font-medium">
              Hạn lập lịch: 16h30 T6 (Đ13.1)
            </span>
            <span className="font-bold">
              {data.weeklySchedule.registeredStaffCount}/{data.weeklySchedule.totalStaffCount} đã lập
            </span>
          </div>
        </div>
      </div>

      {/* 5. Workload & 7-Day Activity Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 5A: Khối lượng theo Chuyên viên */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Khối lượng theo Chuyên viên</h2>
            <Link href="/tasks" className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              Xem theo người →
            </Link>
          </div>

          <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
            {data.staffWorkload.map((s) => {
              const color = getColorForId(s.id);
              return (
                <Link
                  key={s.id}
                  href={`/tasks?ownerId=${s.id}`}
                  className="flex items-center justify-between gap-3 p-1.5 -mx-1.5 rounded-xl hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {s.avatarUrl ? (
                      <img
                        src={resolveAvatarUrl(s.avatarUrl) ?? undefined}
                        alt={s.fullName}
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span
                        className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {getInitials(s.fullName)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold truncate">{s.fullName}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {s.officialTitle}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0 tabular-nums">
                    {s.activeCount} việc
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* 5B: Hoạt động xử lý 7 ngày qua (Stacked Bar Chart) */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Hoạt động xử lý 7 ngày qua</h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Cập nhật tiến độ hằng ngày, hoàn thành và văn bản eOffice
              </p>
            </div>
            <span
              className="text-xs font-semibold px-2.5 py-1 rounded-full border shrink-0"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              7 ngày
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-44 pt-4 px-2">
            {data.activity7Days.map((d) => {
              const total = d.completed + d.updated + d.assigned;
              const heightPct = total > 0 ? Math.max(12, Math.round((total / maxActivity) * 100)) : 8;
              const compPct = total > 0 ? Math.round((d.completed / total) * 100) : 0;
              const updPct = total > 0 ? Math.round((d.updated / total) * 100) : 0;
              const asgPct = Math.max(0, 100 - compPct - updPct);

              return (
                <div
                  key={d.dateKey}
                  className="flex flex-col items-center justify-end h-full gap-2"
                  title={`${d.label} (${formatVnDate(d.dateKey)}): ${d.completed} hoàn thành · ${d.updated} cập nhật · ${d.assigned} mới giao`}
                >
                  <div className="w-full max-w-[34px] h-full flex items-end justify-center">
                    <div
                      className="w-full rounded-t-lg overflow-hidden flex flex-col-reverse transition-all"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: total === 0 ? 'var(--bg-subtle)' : undefined,
                      }}
                    >
                      {total > 0 && (
                        <>
                          {d.completed > 0 && (
                            <div
                              style={{ height: `${compPct}%`, backgroundColor: '#1D4ED8' }}
                            />
                          )}
                          {d.updated > 0 && (
                            <div
                              style={{ height: `${updPct}%`, backgroundColor: '#60A5FA' }}
                            />
                          )}
                          {d.assigned > 0 && (
                            <div
                              style={{ height: `${asgPct}%`, backgroundColor: '#BFDBFE' }}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8]" /> Hoàn thành
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#60A5FA]" /> Cập nhật
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#BFDBFE]" /> Mới giao
            </span>
          </div>
        </div>
      </div>

      {/* 6. Bottom Quick Kanban Board (4 lanes matching prototype) */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <span className="inline-flex" style={{ color: 'var(--accent)' }}>
              <IconLayers size={16} />
            </span>
            Bảng Kanban nhanh theo trạng thái
          </h2>
          <Link href="/tthc" className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            Mở Kanban Hồ sơ TTHC →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {[
            { key: 'inProgress', title: 'Đang xử lý', items: data.kanban.inProgress },
            { key: 'paused', title: 'Tạm dừng đồng hồ', items: data.kanban.paused },
            {
              key: 'waitingApproval',
              title: 'Chờ xác nhận (TT / TP)',
              items: data.kanban.waitingApproval,
            },
            { key: 'completed', title: 'Đã hoàn thành', items: data.kanban.completed },
          ].map((lane) => (
            <div
              key={lane.key}
              className="rounded-2xl p-3 space-y-2.5 border"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold">{lane.title}</span>
                <span
                  className="text-[11px] font-bold px-2 py-0.5 rounded-full border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {lane.items.length}
                </span>
              </div>

              {lane.items.length === 0 ? (
                <div
                  className="p-4 rounded-xl text-center text-xs border border-dashed"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  Chưa có nhiệm vụ
                </div>
              ) : (
                <div className="space-y-2.5">{lane.items.map(renderKanbanCard)}</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Modals & Drawers */}
      <TaskModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={load}
        staff={staff}
        teams={teams}
      />

      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onUpdated={(updated) => {
          setSelectedTask(updated);
          load();
        }}
      />
    </div>
  );
}
