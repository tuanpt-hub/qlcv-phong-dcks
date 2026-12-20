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
  StaffMember,
  TaskItem,
  TeamItem,
} from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useTheme } from '@/components/ThemeProvider';
import { TaskModal } from '@/components/TaskModal';
import { TaskDetailDrawer } from '@/components/TaskDetailDrawer';
import { LoadingState } from '@/components/LoadingState';
import {
  IconDownload,
  IconPlus,
  IconSearch,
  IconSidebarToggle,
  IconUsers,
} from '@/components/Icons';

interface TaskListResponse {
  items: TaskItem[];
  stateCounts: Record<'ALL' | TaskVisualState, number>;
  memberCounts: Record<string, number>;
  total: number;
}

function TasksContent() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const searchParams = useSearchParams();
  const initialState = (searchParams.get('visualState') as 'ALL' | TaskVisualState) ?? 'ALL';

  const [visualState, setVisualState] = useState<'ALL' | TaskVisualState>(initialState);
  const [ownerId, setOwnerId] = useState<string>('');
  const [teamId, setTeamId] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [memberRailCollapsed, setMemberRailCollapsed] = useState(false);

  const [data, setData] = useState<TaskListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  const buildQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (visualState !== 'ALL') qs.set('visualState', visualState);
    if (ownerId) qs.set('ownerId', ownerId);
    if (teamId) qs.set('teamId', teamId);
    if (search.trim()) qs.set('search', search.trim());
    const str = qs.toString();
    return str ? `?${str}` : '';
  }, [visualState, ownerId, teamId, search]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<TaskListResponse>(`/views/tasks${buildQuery()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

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
    loadTasks().catch(() => {});
  }, [loadTasks]);

  if (!user) return null;

  const canCreate =
    canDo(user, 'assign_any').allowed ||
    user.ledTeamIds.length > 0 ||
    canDo(user, 'self_create_task').allowed;

  const showMemberRail = user.systemRole !== 'CV' || user.ledTeamIds.length > 0;
  const visibleStaff = staff.filter(
    (s) => s.systemRole !== 'LDS' && (data?.memberCounts[s.id] ?? 0) > 0,
  );

  return (
    <div className="space-y-4 w-full">
      {/* Header + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Danh sách nhiệm vụ</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Lọc nhanh 1-click đủ 7 trạng thái · Xuất Excel giữ nguyên 7 màu + AutoFilter
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadExcelExport(buildQuery())}
            className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <IconDownload size={16} /> Xuất Excel (.xlsx)
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-2 cursor-pointer"
            >
              <IconPlus size={16} />
              {canDo(user, 'assign_any').allowed
                ? 'Giao nhiệm vụ'
                : user.ledTeamIds.length > 0
                  ? 'Giao việc Tổ / Tự thêm'
                  : 'Tự thêm việc'}
            </button>
          )}
        </div>
      </div>

      {/* 1-Click 7-State Filter Bar (Exact PRD Section 4.3.A Order) */}
      <div className="surface-card rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setVisualState('ALL')}
            className="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-colors"
            style={{
              backgroundColor:
                visualState === 'ALL' ? 'var(--accent)' : 'var(--bg-subtle)',
              color:
                visualState === 'ALL' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              borderColor:
                visualState === 'ALL' ? 'var(--accent)' : 'var(--border-subtle)',
            }}
          >
            Tất cả ({data?.stateCounts.ALL ?? 0})
          </button>

          {TASK_VISUAL_STATES.map((st) => {
            const meta = VISUAL_STATE_META[st];
            const active = visualState === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setVisualState(st)}
                className="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-all flex items-center gap-1.5"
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
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: active ? '#FFFFFF' : meta.hex }}
                />
                <span>
                  {meta.label} ({data?.stateCounts[st] ?? 0})
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Team Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <IconSearch
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 opacity-60"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã NV-xxxx, tên nhiệm vụ, số văn bản, doanh nghiệp, chủ trì..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </div>
          <select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="sm:w-72 px-3 py-2 rounded-xl border text-sm"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <option value="">Tất cả Tổ công tác</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: Collapsible Member Icon-Rail + Proportional Task Table / Mobile Cards */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {showMemberRail && (
          <aside
            className={`surface-card rounded-2xl p-2.5 shrink-0 transition-all duration-200 w-full ${
              memberRailCollapsed ? 'lg:w-[68px]' : 'lg:w-[235px]'
            }`}
          >
            <div className="flex items-center justify-between px-1.5 pb-2 mb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              {!memberRailCollapsed && (
                <span className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                  <IconUsers size={14} /> Chuyên viên
                </span>
              )}
              <button
                type="button"
                onClick={() => setMemberRailCollapsed((c) => !c)}
                title={memberRailCollapsed ? 'Mở rộng cột Chuyên viên' : 'Thu gọn cột Chuyên viên'}
                className="p-1.5 rounded-lg cursor-pointer mx-auto lg:mx-0"
                style={{ color: 'var(--text-muted)' }}
              >
                <IconSidebarToggle size={16} />
              </button>
            </div>

            <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0">
              <button
                type="button"
                onClick={() => setOwnerId('')}
                title="Toàn bộ cán bộ"
                className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${
                  memberRailCollapsed ? 'lg:justify-center lg:px-0' : 'justify-between'
                }`}
                style={{
                  backgroundColor: !ownerId ? 'var(--accent-soft)' : 'transparent',
                  color: !ownerId ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <span className="truncate">{memberRailCollapsed ? 'All' : 'Tất cả cán bộ'}</span>
                {!memberRailCollapsed && <span>{data?.stateCounts.ALL ?? 0}</span>}
              </button>

              {visibleStaff.map((m) => {
                const active = ownerId === m.id;
                const initials = m.fullName
                  .split(' ')
                  .slice(-2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase();
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setOwnerId(active ? '' : m.id)}
                    title={`${m.fullName} (${data?.memberCounts[m.id] ?? 0} việc)`}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-xl text-xs font-medium cursor-pointer shrink-0 ${
                      memberRailCollapsed ? 'lg:justify-center lg:px-0' : 'justify-between'
                    }`}
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold border"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        {initials}
                      </span>
                      {!memberRailCollapsed && (
                        <span className="truncate">{m.fullName}</span>
                      )}
                    </div>
                    {!memberRailCollapsed && (
                      <span className="text-xs font-bold shrink-0">
                        {data?.memberCounts[m.id] ?? 0}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Task List: Proportional Table on PC (>= 1024px) & Full-Text Cards on Mobile/Tablet (< 1024px) */}
        <div className="flex-1 min-w-0 w-full">
          {/* Desktop Table */}
          <div className="hidden lg:block surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr
                    className="border-b text-xs uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="py-3 px-3 whitespace-nowrap w-[8%]">Mã NV</th>
                    <th className="py-3 px-3 w-[38%]">Tên nhiệm vụ / Văn bản</th>
                    <th className="py-3 px-3 w-[18%]">Tổ công tác</th>
                    <th className="py-3 px-3 whitespace-nowrap w-[14%]">Chủ trì</th>
                    <th className="py-3 px-3 whitespace-nowrap w-[9%]">Hạn</th>
                    <th className="py-3 px-3 whitespace-nowrap w-[6%]">Tiến độ</th>
                    <th className="py-3 px-3 whitespace-nowrap w-[7%]">Tình trạng</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && !data && (
                    <tr>
                      <td colSpan={7}>
                        <LoadingState compact />
                      </td>
                    </tr>
                  )}
                  {(!loading || data) && (data?.items ?? []).map((t) => {
                    const meta = VISUAL_STATE_META[t.visualState];
                    return (
                      <tr
                        key={t.id}
                        onClick={() => setSelectedTask(t)}
                        className="border-b cursor-pointer transition-opacity hover:opacity-90"
                        style={{
                          backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <td className="py-3 px-3 font-mono font-bold whitespace-nowrap">
                          {t.code}
                        </td>
                        <td className="py-3 px-3">
                          <div
                            className="font-semibold line-clamp-2"
                            title={t.title}
                          >
                            {t.title}
                          </div>
                          {(t.docInNo || t.orgName) && (
                            <div
                              className="text-xs mt-0.5 truncate max-w-[440px]"
                              style={{ color: 'var(--text-muted)' }}
                              title={[t.docInNo, t.orgName].filter(Boolean).join(' · ')}
                            >
                              {[t.docInNo, t.orgName].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className="text-xs line-clamp-2"
                            title={t.team?.name ?? 'Trực tiếp'}
                          >
                            {t.team?.name ?? 'Trực tiếp'}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-medium">
                          {t.owner.fullName}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-medium">
                          {toVietnamDateKey(t.dueDate)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-bold">
                          {t.progressPct}%
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              color: theme === 'dark' ? meta.darkText : meta.lightText,
                              borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
                            }}
                          >
                            {meta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && data && data.items.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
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
          </div>

          {/* Mobile & Tablet Full-Text Card View (Zero truncation per PRD Section 5) */}
          <div className="lg:hidden space-y-3">
            {loading && !data && (
              <div className="surface-card rounded-2xl">
                <LoadingState compact />
              </div>
            )}
            {(!loading || data) && (data?.items ?? []).map((t) => {
              const meta = VISUAL_STATE_META[t.visualState];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTask(t)}
                  className="w-full text-left surface-card rounded-2xl p-4 border-l-4 space-y-2 cursor-pointer"
                  style={{ borderLeftColor: meta.hex }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold">{t.code}</span>
                    <span
                      className="text-xs font-semibold px-2.5 py-0.5 rounded-full border"
                      style={{
                        backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
                        color: theme === 'dark' ? meta.darkText : meta.lightText,
                        borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
                      }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div className="text-[15px] font-semibold leading-snug whitespace-normal">
                    {t.title}
                  </div>
                  <div
                    className="text-xs sm:text-sm space-y-0.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <div>Tổ: {t.team?.name ?? 'Nhiệm vụ trực tiếp'}</div>
                    <div>
                      Chủ trì: <strong>{t.owner.fullName}</strong> · Hạn:{' '}
                      <strong>{toVietnamDateKey(t.dueDate)}</strong> · Tiến độ:{' '}
                      <strong>{t.progressPct}%</strong>
                    </div>
                  </div>
                </button>
              );
            })}
            {!loading && data && data.items.length === 0 && (
              <div
                className="surface-card rounded-2xl p-8 text-center text-sm"
                style={{ color: 'var(--text-muted)' }}
              >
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
