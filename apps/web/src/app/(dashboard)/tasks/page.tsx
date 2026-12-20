'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  canDo,
  TASK_VISUAL_STATES,
  TaskVisualState,
  toVietnamDateKey,
  VISUAL_STATE_META,
} from '@qlcv/shared';
import {
  apiFetch,
  downloadExcelExport,
  resolveAvatarUrl,
  StaffMember,
  TaskItem,
  TeamItem,
} from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useTheme } from '@/components/ThemeProvider';
import { TaskModal } from '@/components/TaskModal';
import { TaskDetailDrawer } from '@/components/TaskDetailDrawer';
import { LoadingState } from '@/components/LoadingState';
import { getInitials } from '@/components/AccountProfileModal';
import {
  IconAlert,
  IconDownload,
  IconList,
  IconPlus,
  IconSearch,
} from '@/components/Icons';

interface MemberBreakdown {
  overdue: number;
  dueSoon: number;
  other: number;
  total: number;
}

interface TaskListResponse {
  items: TaskItem[];
  stateCounts: Record<'ALL' | TaskVisualState, number>;
  memberCounts: Record<string, number>;
  memberBreakdown?: Record<string, MemberBreakdown>;
  total: number;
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

const TASK_TYPE_LABELS: Record<string, string> = {
  CHI_DAO: 'Chỉ đạo',
  TTHC: 'TTHC',
  BAO_CAO: 'Báo cáo định kỳ',
  KIEM_TRA: 'Thanh tra / KT',
  PHOI_HOP: 'Phối hợp',
  KHAC: 'Khác',
};

const TASK_SOURCE_LABELS: Record<string, string> = {
  EOFFICE: 'eOffice',
  TP_ASSIGN: 'TP giao',
  TT_ASSIGN: 'Tổ trưởng giao',
  SELF: 'Tự thêm',
};

function getColorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function formatVnDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

function TasksContent() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const searchParams = useSearchParams();
  const initialState = (searchParams.get('visualState') as 'ALL' | TaskVisualState) ?? 'ALL';
  const initialOwner = searchParams.get('ownerId') ?? '';

  const [visualState, setVisualState] = useState<'ALL' | TaskVisualState>(initialState);
  const [ownerId, setOwnerId] = useState<string>(initialOwner);
  const [teamId, setTeamId] = useState<string>('');
  const [taskType, setTaskType] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [memberRailCollapsed, setMemberRailCollapsed] = useState(false);

  const [data, setData] = useState<TaskListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const buildQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (visualState !== 'ALL') qs.set('visualState', visualState);
    if (ownerId) qs.set('ownerId', ownerId);
    if (teamId) qs.set('teamId', teamId);
    if (taskType) qs.set('type', taskType);
    if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim());
    const str = qs.toString();
    return str ? `?${str}` : '';
  }, [visualState, ownerId, teamId, taskType, debouncedSearch]);

  const loadTasks = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const res = await apiFetch<TaskListResponse>(`/views/tasks${buildQuery()}`, {
          signal,
        });
        if (!signal?.aborted) {
          setData(res);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [buildQuery],
  );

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

  useEffect(() => {
    const controller = new AbortController();
    loadTasks(controller.signal);
    return () => controller.abort();
  }, [loadTasks]);

  if (!user) return null;

  const canCreate =
    canDo(user, 'assign_any').allowed ||
    user.ledTeamIds.length > 0 ||
    canDo(user, 'self_create_task').allowed;

  const isFullDeptScope =
    user.systemRole === 'TP' ||
    user.systemRole === 'PP' ||
    user.systemRole === 'LDS' ||
    user.systemRole === 'ADMIN';

  const showMemberRail = isFullDeptScope || user.ledTeamIds.length > 0;

  const visibleStaff = staff.filter((s) => {
    if (s.systemRole === 'LDS' || s.systemRole === 'ADMIN') return false;
    if (isFullDeptScope) return true;
    return (
      s.id === user.id ||
      s.memberTeamIds.some((tid) => user.ledTeamIds.includes(tid)) ||
      (data?.memberCounts[s.id] ?? 0) > 0
    );
  });

  const headingTitle = isFullDeptScope
    ? 'Danh sách nhiệm vụ toàn phòng'
    : user.ledTeamIds.length > 0
      ? 'Danh sách nhiệm vụ Tổ công tác'
      : 'Danh sách nhiệm vụ của tôi';

  const totalAllForRail = Object.values(data?.memberCounts ?? {}).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4 w-full">
      {/* Header Row matching prototype */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{headingTitle}</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Tô màu theo 7 trạng thái nghiệp vụ · Chọn nhanh tình trạng bằng 1 click
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadExcelExport(buildQuery())}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <IconDownload size={16} /> Xuất Excel
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer"
            >
              <IconPlus size={16} /> Tạo nhiệm vụ
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Layout: Left Member Panel + Right Unified Filter & Table Card */}
      <div className="flex flex-col lg:flex-row gap-4 items-start w-full">
        {/* Left Collapsible Member Panel ("Xem theo Chuyên viên") */}
        {showMemberRail && (
          <aside
            className={`w-full shrink-0 surface-card rounded-2xl p-3 transition-all duration-200 ${
              memberRailCollapsed ? 'lg:w-[70px]' : 'lg:w-[228px]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              {!memberRailCollapsed && (
                <span className="text-xs font-bold">Xem theo Chuyên viên</span>
              )}
              <button
                type="button"
                onClick={() => setMemberRailCollapsed((c) => !c)}
                title={memberRailCollapsed ? 'Mở rộng danh sách chuyên viên' : 'Thu gọn danh sách chuyên viên'}
                className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-lg border cursor-pointer hover:opacity-80 text-xs font-bold mx-auto lg:mx-0"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                {memberRailCollapsed ? '»' : '«'}
              </button>
            </div>

            <div className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0 lg:max-h-[72vh] lg:overflow-y-auto">
              {/* All tasks button */}
              <button
                type="button"
                onClick={() => setOwnerId('')}
                title="Tất cả nhiệm vụ"
                className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
                  memberRailCollapsed ? 'lg:justify-center lg:px-0' : 'justify-between'
                }`}
                style={{
                  backgroundColor: !ownerId ? 'var(--accent-soft)' : 'transparent',
                  color: !ownerId ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <IconList size={15} className="shrink-0" />
                  {!memberRailCollapsed && <span className="truncate">Tất cả nhiệm vụ</span>}
                </span>
                {!memberRailCollapsed && (
                  <span
                    className="px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: !ownerId ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {ownerId ? totalAllForRail : (data?.stateCounts.ALL ?? totalAllForRail)}
                  </span>
                )}
              </button>

              {visibleStaff.map((m) => {
                const active = ownerId === m.id;
                const color = getColorForId(m.id);
                const bd = data?.memberBreakdown?.[m.id] ?? {
                  overdue: 0,
                  dueSoon: 0,
                  other: data?.memberCounts[m.id] ?? 0,
                  total: data?.memberCounts[m.id] ?? 0,
                };
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setOwnerId(active ? '' : m.id)}
                    title={`${m.fullName} — Quá hạn: ${bd.overdue} · Sắp hạn: ${bd.dueSoon} · Đang xử lý khác: ${bd.other}`}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-xl text-xs font-medium cursor-pointer shrink-0 transition-colors ${
                      memberRailCollapsed ? 'lg:justify-center lg:px-0' : 'justify-between'
                    }`}
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {m.avatarUrl ? (
                        <img
                          src={resolveAvatarUrl(m.avatarUrl) ?? undefined}
                          alt={m.fullName}
                          className="w-7 h-7 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <span
                          className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold text-white"
                          style={{ backgroundColor: color }}
                        >
                          {getInitials(m.fullName)}
                        </span>
                      )}
                      {!memberRailCollapsed && (
                        <span className="truncate font-medium">{m.fullName}</span>
                      )}
                    </div>
                    {!memberRailCollapsed && (
                      <span className="text-[11px] font-bold shrink-0 tabular-nums tracking-tight">
                        <span className="text-rose-600 dark:text-rose-400">{bd.overdue}</span>
                        <span className="opacity-40 mx-0.5">·</span>
                        <span className="text-amber-600 dark:text-amber-400">{bd.dueSoon}</span>
                        <span className="opacity-40 mx-0.5">·</span>
                        <span className="text-blue-600 dark:text-blue-400">{bd.other}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Right Main Unified Card: Filters + 7-State 1-Click Pills + Tinted Table */}
        <div className="flex-1 min-w-0 w-full surface-card rounded-2xl overflow-hidden">
          {/* Top Filters & 7-State Quick-Click Pills */}
          <div
            className="p-4 space-y-3 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="relative sm:col-span-5">
                <IconSearch
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm nhanh theo mã NV hoặc tên..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <option value="">Loại việc: Tất cả</option>
                  <option value="CHI_DAO">Loại: Chỉ đạo / Điều hành</option>
                  <option value="TTHC">Loại: Hồ sơ TTHC</option>
                  <option value="BAO_CAO">Loại: Báo cáo định kỳ</option>
                  <option value="KIEM_TRA">Loại: Thanh tra / Kiểm tra</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <select
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <option value="">Tổ: Tất cả</option>
                  {teams.map((tm) => (
                    <option key={tm.id} value={tm.id}>
                      {tm.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 1-Click 7-State Filter Pills (Matching prototype soft tinted pills with colored dot + count badge) */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Tình trạng (chọn nhanh 1 click):
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVisualState('ALL')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-all"
                  style={{
                    backgroundColor:
                      visualState === 'ALL'
                        ? theme === 'dark'
                          ? 'var(--accent)'
                          : '#0F172A'
                        : 'var(--bg-subtle)',
                    color:
                      visualState === 'ALL'
                        ? theme === 'dark'
                          ? 'var(--accent-fg)'
                          : '#FFFFFF'
                        : 'var(--text-secondary)',
                    borderColor:
                      visualState === 'ALL' ? 'transparent' : 'var(--border-subtle)',
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{
                      backgroundColor:
                        visualState === 'ALL'
                          ? theme === 'dark'
                            ? '#0B0E11'
                            : '#FFFFFF'
                          : '#64748B',
                    }}
                  />
                  <span>Tất cả</span>
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[11px] font-bold leading-none tabular-nums"
                    style={{
                      backgroundColor:
                        visualState === 'ALL'
                          ? 'rgba(255,255,255,0.2)'
                          : 'var(--bg-surface)',
                    }}
                  >
                    {data?.stateCounts.ALL ?? 0}
                  </span>
                </button>

                {TASK_VISUAL_STATES.map((st) => {
                  const meta = VISUAL_STATE_META[st];
                  const active = visualState === st;
                  const count = data?.stateCounts[st] ?? 0;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setVisualState(active ? 'ALL' : st)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-all"
                      style={{
                        backgroundColor: active
                          ? meta.hex
                          : theme === 'dark'
                            ? meta.darkBg
                            : meta.lightBg,
                        color: active
                          ? '#FFFFFF'
                          : theme === 'dark'
                            ? meta.darkText
                            : meta.lightText,
                        borderColor: active
                          ? meta.hex
                          : theme === 'dark'
                            ? meta.darkBorder
                            : meta.lightBorder,
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: active ? '#FFFFFF' : meta.hex }}
                      />
                      <span>{meta.label}</span>
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[11px] font-bold leading-none tabular-nums"
                        style={{
                          backgroundColor: active
                            ? 'rgba(255,255,255,0.22)'
                            : theme === 'dark'
                              ? 'rgba(255,255,255,0.08)'
                              : 'rgba(255,255,255,0.75)',
                        }}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Desktop Tinted Table (>= lg) matching prototype columns */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr
                  className="border-b text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <th className="py-3 px-3 whitespace-nowrap w-[82px]">Mã NV</th>
                  <th className="py-3 px-3 min-w-[200px]">Nhiệm vụ</th>
                  <th className="py-3 px-2.5 whitespace-nowrap w-[108px]">Loại / Nguồn</th>
                  <th className="py-3 px-2.5 whitespace-nowrap w-[138px]">Chủ trì</th>
                  <th className="py-3 px-2.5 w-[132px]">Tổ</th>
                  <th className="py-3 px-3 whitespace-nowrap w-[122px] text-right">Hạn / Tiến độ</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data && (
                  <tr>
                    <td colSpan={6}>
                      <LoadingState compact />
                    </td>
                  </tr>
                )}
                {(!loading || data) &&
                  (data?.items ?? []).map((t) => {
                    const meta = VISUAL_STATE_META[t.visualState];
                    const typeLabel = TASK_TYPE_LABELS[t.type] ?? t.type;
                    const sourceLabel = TASK_SOURCE_LABELS[t.source] ?? t.source;
                    return (
                      <tr
                        key={t.id}
                        onClick={() => setSelectedTask(t)}
                        className="border-b cursor-pointer transition-opacity hover:opacity-90 align-top"
                        style={{
                          backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <td className="py-3 px-3 font-mono font-bold whitespace-nowrap text-blue-600 dark:text-blue-400">
                          {t.code}
                        </td>

                        <td className="py-3 px-3">
                          <div
                            className="font-semibold leading-snug line-clamp-2"
                            title={t.title}
                          >
                            {t.title}
                          </div>
                          {t.hasBlocker && (
                            <div
                              className="text-xs mt-1 text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1"
                              title={t.blockerNote ?? 'Đang báo vướng mắc'}
                            >
                              <IconAlert size={13} className="shrink-0" />
                              <span
                                className="truncate max-w-[260px]"
                                title={`Có vướng mắc${t.blockerNote ? `: ${t.blockerNote}` : ''}`}
                              >
                                Có vướng mắc{t.blockerNote ? `: ${t.blockerNote}` : ''}
                              </span>
                            </div>
                          )}
                          {!t.hasBlocker && (t.docInNo || t.orgName) && (
                            <div
                              className="text-xs mt-0.5 truncate max-w-[260px]"
                              style={{ color: 'var(--text-muted)' }}
                              title={[t.docInNo, t.orgName].filter(Boolean).join(' · ')}
                            >
                              {[t.docInNo, t.orgName].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-2.5 whitespace-nowrap">
                          <div className="font-medium text-xs">{typeLabel}</div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {sourceLabel}
                          </div>
                        </td>

                        <td className="py-3 px-2.5 font-medium">
                          <div className="whitespace-nowrap text-xs sm:text-[13px]">{t.owner.fullName}</div>
                          {t.coOwners && t.coOwners.length > 0 && (
                            <div
                              className="text-[11px] mt-0.5 text-violet-700 dark:text-violet-300 truncate max-w-[130px]"
                              title={`Phối hợp: ${t.coOwners.map((c) => c.fullName).join(', ')}`}
                            >
                              PH: {t.coOwners.map((c) => c.fullName).join(', ')}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-2.5">
                          <span
                            className="text-xs leading-snug line-clamp-2"
                            title={t.team?.name ?? '—'}
                          >
                            {t.team?.name ?? '—'}
                          </span>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap text-right">
                          <div className="text-xs font-semibold tabular-nums">
                            {formatVnDate(toVietnamDateKey(t.dueDate))}
                          </div>
                          <div className="mt-1 flex items-center justify-end gap-1">
                            <span className="text-[11px] font-bold tabular-nums opacity-80">
                              {t.progressPct}%
                            </span>
                            <span
                              className="inline-block text-[11px] font-semibold px-1.5 py-0.5 rounded-full border"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                color: theme === 'dark' ? meta.darkText : meta.lightText,
                                borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
                              }}
                            >
                              {meta.label}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                {!loading && data && data.items.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-sm"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Không có nhiệm vụ nào khớp bộ lọc hiện tại.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Full-Text Card List (< lg) — Zero data hidden */}
          <div className="lg:hidden p-3 space-y-2.5">
            {loading && !data && <LoadingState compact />}
            {(!loading || data) &&
              (data?.items ?? []).map((t) => {
                const meta = VISUAL_STATE_META[t.visualState];
                const typeLabel = TASK_TYPE_LABELS[t.type] ?? t.type;
                const sourceLabel = TASK_SOURCE_LABELS[t.source] ?? t.source;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTask(t)}
                    className="w-full text-left rounded-2xl p-4 border border-l-4 space-y-2 cursor-pointer"
                    style={{
                      backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
                      borderColor: 'var(--border-subtle)',
                      borderLeftColor: meta.hex,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        {t.code}
                      </span>
                      <span
                        className="text-xs font-semibold px-2.5 py-0.5 rounded-full border"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: theme === 'dark' ? meta.darkText : meta.lightText,
                          borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
                        }}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <div className="text-[15px] font-semibold leading-snug break-words">
                      {t.title}
                    </div>

                    {t.hasBlocker && (
                      <div className="text-xs text-rose-600 dark:text-rose-400 font-semibold flex items-start gap-1">
                        <IconAlert size={14} className="shrink-0 mt-0.5" />
                        <span>Có vướng mắc{t.blockerNote ? `: ${t.blockerNote}` : ''}</span>
                      </div>
                    )}

                    <div className="text-xs space-y-1" style={{ color: 'var(--text-secondary)' }}>
                      <div>
                        <strong>{typeLabel}</strong> · {sourceLabel} · Tổ: {t.team?.name ?? 'Trực tiếp'}
                      </div>
                      <div>
                        Chủ trì: <strong>{t.owner.fullName}</strong> · Hạn:{' '}
                        <strong>{formatVnDate(toVietnamDateKey(t.dueDate))}</strong> · Tiến độ:{' '}
                        <strong>{t.progressPct}%</strong>
                      </div>
                      {t.coOwners && t.coOwners.length > 0 && (
                        <div className="text-violet-700 dark:text-violet-300">
                          Phối hợp: <strong>{t.coOwners.map((c) => c.fullName).join(', ')}</strong>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}

            {!loading && data && data.items.length === 0 && (
              <div className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                Không có nhiệm vụ nào khớp bộ lọc hiện tại.
              </div>
            )}
          </div>
        </div>
      </div>

      <TaskModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={loadTasks}
        staff={staff}
        teams={teams}
      />

      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onUpdated={(updated) => {
          setSelectedTask(updated);
          loadTasks();
        }}
      />
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <TasksContent />
    </Suspense>
  );
}
