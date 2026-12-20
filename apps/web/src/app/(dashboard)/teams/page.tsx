'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  canDo,
  TeamMilestone,
  toVietnamDateKey,
  VISUAL_STATE_META,
} from '@qlcv/shared';
import { apiFetch, StaffMember, TaskItem, TeamItem } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useTheme } from '@/components/ThemeProvider';
import { TaskDetailDrawer } from '@/components/TaskDetailDrawer';
import { TaskModal } from '@/components/TaskModal';
import { LoadingState } from '@/components/LoadingState';
import {
  IconCheck,
  IconEdit,
  IconPlus,
  IconUsers,
  IconX,
} from '@/components/Icons';

interface TeamSummaryItem extends TeamItem {
  coordinatorId: string | null;
  milestones: TeamMilestone[];
  stats: {
    total: number;
    active: number;
    waitTt: number;
    overdue: number;
    completed: number;
  };
  permissions: {
    canEditTeam: boolean;
    canChangeLeader: boolean;
    canAssignInTeam: boolean;
  };
}

interface TeamDetailResponse {
  id: string;
  name: string;
  type: 'REGULAR' | 'PROJECT';
  description: string | null;
  leaderId: string;
  leader: { id: string; fullName: string; officialTitle: string };
  coordinatorId: string | null;
  coordinator: { id: string; fullName: string; officialTitle: string } | null;
  progressPct: number;
  startDate: string | null;
  endDate: string | null;
  milestones: TeamMilestone[];
  memberIds: string[];
  members: Array<{
    id: string;
    fullName: string;
    officialTitle: string;
    systemRole: string;
    areaSummary: string | null;
    ownedCount: number;
    completedCount: number;
  }>;
  tasks: TaskItem[];
  waitTtQueue: TaskItem[];
  activityFeed: Array<{
    id: string;
    taskCode: string;
    taskTitle: string;
    content: string;
    createdAt: string;
    actor: { fullName: string; officialTitle: string };
  }>;
  weekStartDate: string;
  teamSchedules: Array<{
    id: string;
    dayOfWeek: number;
    slot: 'AM' | 'PM';
    type: string;
    content: string;
    user: { id: string; fullName: string };
  }>;
  permissions: {
    canEditTeam: boolean;
    canChangeLeader: boolean;
    canAssignInTeam: boolean;
    canApproveTt: boolean;
  };
}

type ViewTab =
  | 'weekly'
  | 'gantt'
  | 'wait_tt'
  | 'list'
  | 'kanban'
  | 'activity'
  | 'schedule'
  | 'members';

const VIEW_TABS: Array<{ key: ViewTab; label: string }> = [
  { key: 'weekly', label: 'Theo tuần' },
  { key: 'gantt', label: 'Gantt & Mốc' },
  { key: 'wait_tt', label: 'Chờ TT duyệt' },
  { key: 'list', label: 'Danh sách' },
  { key: 'kanban', label: 'Kanban' },
  { key: 'activity', label: 'Dòng hoạt động' },
  { key: 'schedule', label: 'Lịch tuần Tổ' },
  { key: 'members', label: 'Thành viên' },
];

const DAY_NAMES = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];

export default function TeamsPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [teams, setTeams] = useState<TeamSummaryItem[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [activeTeamId, setActiveTeamId] = useState<string>('');
  const [detail, setDetail] = useState<TeamDetailResponse | null>(null);
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeTab, setActiveTab] = useState<ViewTab>('weekly');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);

  // Create / Edit Team modal
  const [teamModalMode, setTeamModalMode] = useState<'create' | 'edit' | null>(null);
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<'REGULAR' | 'PROJECT'>('PROJECT');
  const [formDesc, setFormDesc] = useState('');
  const [formLeaderId, setFormLeaderId] = useState('');
  const [formProgress, setFormProgress] = useState(0);
  const [formMemberIds, setFormMemberIds] = useState<string[]>([]);
  const [savingTeam, setSavingTeam] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTeams = useCallback(async () => {
    try {
      const [tRes, uRes] = await Promise.all([
        apiFetch<TeamSummaryItem[]>('/teams'),
        apiFetch<StaffMember[]>('/users'),
      ]);
      setTeams(tRes);
      setStaff(uRes.filter((u) => u.systemRole !== 'LDS'));
      setActiveTeamId((prev) =>
        prev && tRes.some((t) => t.id === prev) ? prev : (tRes[0]?.id ?? ''),
      );
    } finally {
      setLoadingTeams(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    try {
      const res = await apiFetch<TeamDetailResponse>(`/teams/${id}`);
      setDetail(res);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadTeams().catch(() => {});
  }, [loadTeams]);

  useEffect(() => {
    if (activeTeamId) {
      loadDetail(activeTeamId).catch(() => {});
    }
  }, [activeTeamId, loadDetail]);

  if (!user) return null;

  const canCreateTeam = canDo(user, 'create_team').allowed;

  const openCreateModal = () => {
    setError(null);
    setFormName('');
    setFormType('PROJECT');
    setFormDesc('');
    setFormLeaderId(staff[0]?.id ?? user.id);
    setFormProgress(0);
    setFormMemberIds([user.id]);
    setTeamModalMode('create');
  };

  const openEditModal = () => {
    if (!detail) return;
    setError(null);
    setFormName(detail.name);
    setFormType(detail.type);
    setFormDesc(detail.description ?? '');
    setFormLeaderId(detail.leaderId);
    setFormProgress(detail.progressPct);
    setFormMemberIds(detail.memberIds);
    setTeamModalMode('edit');
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTeam(true);
    setError(null);
    try {
      if (teamModalMode === 'create') {
        const created = await apiFetch<{ id: string }>('/teams', {
          method: 'POST',
          body: JSON.stringify({
            name: formName,
            type: formType,
            description: formDesc || null,
            leaderId: formLeaderId,
            memberIds: formMemberIds,
          }),
        });
        setTeamModalMode(null);
        await loadTeams();
        setActiveTeamId(created.id);
      } else if (teamModalMode === 'edit' && detail) {
        const payload: Record<string, unknown> = {
          name: formName,
          type: formType,
          description: formDesc || null,
          progressPct: formProgress,
          memberIds: formMemberIds,
        };
        if (detail.permissions.canChangeLeader && formLeaderId !== detail.leaderId) {
          payload.leaderId = formLeaderId;
        }
        await apiFetch(`/teams/${detail.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setTeamModalMode(null);
        await loadTeams();
        await loadDetail(detail.id);
      }
    } catch (err: any) {
      setError(err?.message ?? 'Không thể lưu thông tin Tổ công tác.');
    } finally {
      setSavingTeam(false);
    }
  };

  const toggleMilestone = async (mId: string) => {
    if (!detail || !detail.permissions.canEditTeam) return;
    const next = detail.milestones.map((m) =>
      m.id === mId ? { ...m, done: !m.done } : m,
    );
    await apiFetch(`/teams/${detail.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ milestones: next }),
    });
    await loadDetail(detail.id);
  };

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <IconUsers size={22} /> Tổ công tác (Phụ lục III &amp; Điều 7)
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Phạm vi hiển thị tuân thủ Quy chế · Trưởng phòng tạo Tổ/đổi Tổ trưởng · Tổ trưởng điều hành &amp; giao việc trong Tổ
          </p>
        </div>
        {canCreateTeam && (
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer"
          >
            <IconPlus size={16} /> Tạo Tổ công tác mới
          </button>
        )}
      </div>

      {/* Team Selector Strip */}
      {loadingTeams ? (
        <div className="surface-card rounded-2xl">
          <LoadingState compact />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {teams.map((t) => {
            const active = t.id === activeTeamId;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTeamId(t.id)}
                className="text-left surface-card rounded-2xl p-4 cursor-pointer transition-all"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm leading-snug">{t.name}</div>
                  <span className="text-xs font-bold shrink-0">{t.progressPct}%</span>
                </div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  Tổ trưởng: <strong>{t.leader.fullName}</strong> · {t.memberIds.length} thành viên
                </div>
                <div className="flex flex-wrap gap-2 mt-2 text-xs">
                  <span>Đang làm: <strong>{t.stats.active}</strong></span>
                  {t.stats.waitTt > 0 && (
                    <span className="text-teal-500 font-semibold">
                      Chờ TT: {t.stats.waitTt}
                    </span>
                  )}
                  {t.stats.overdue > 0 && (
                    <span className="text-red-500 font-semibold">
                      Quá hạn: {t.stats.overdue}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Team Workspace */}
      {loadingDetail && !detail && (
        <div className="surface-card rounded-2xl">
          <LoadingState compact />
        </div>
      )}
      {detail && (
        <div className="surface-card rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{detail.name}</h2>
                <span className="text-xs px-2 py-0.5 rounded-full border" style={{ borderColor: 'var(--border-subtle)' }}>
                  {detail.type === 'REGULAR' ? 'Tổ thường xuyên' : 'Tổ chuyên đề / Dự án'}
                </span>
              </div>
              {detail.description && (
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {detail.description}
                </p>
              )}
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Tổ trưởng: <strong>{detail.leader.fullName}</strong> · Tiến độ chung:{' '}
                <strong>{detail.progressPct}%</strong> · Thành viên: {detail.members.length}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {detail.permissions.canEditTeam && (
                <button
                  type="button"
                  onClick={openEditModal}
                  className="px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <IconEdit size={15} /> Chỉnh sửa Tổ
                </button>
              )}
              {detail.permissions.canAssignInTeam && (
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer"
                >
                  <IconPlus size={15} /> Giao việc trong Tổ
                </button>
              )}
            </div>
          </div>

          {/* 8 View Mode Tabs (PRD M08) */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {VIEW_TABS.map((tab) => {
              const active = activeTab === tab.key;
              const badge =
                tab.key === 'wait_tt' && detail.waitTtQueue.length > 0
                  ? ` (${detail.waitTtQueue.length})`
                  : '';
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                    color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  {tab.label}
                  {badge}
                </button>
              );
            })}
          </div>

          {/* View 1: Weekly */}
          {activeTab === 'weekly' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {[
                {
                  title: 'Quá hạn & Sắp hạn (≤ 3 ngày)',
                  color: '#EF4444',
                  items: detail.tasks.filter(
                    (t) =>
                      t.status !== 'COMPLETED' &&
                      (t.visualState === 'OVERDUE' || t.visualState === 'DUE_SOON'),
                  ),
                },
                {
                  title: 'Đang triển khai trong hạn',
                  color: '#10B981',
                  items: detail.tasks.filter(
                    (t) =>
                      t.status !== 'COMPLETED' &&
                      t.visualState !== 'OVERDUE' &&
                      t.visualState !== 'DUE_SOON',
                  ),
                },
                {
                  title: 'Đã hoàn thành',
                  color: '#3B82F6',
                  items: detail.tasks.filter((t) => t.status === 'COMPLETED'),
                },
              ].map((group) => (
                <div
                  key={group.title}
                  className="rounded-xl p-3.5 border space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span style={{ color: group.color }}>{group.title}</span>
                    <span>{group.items.length}</span>
                  </div>
                  {group.items.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTask(t)}
                      className="w-full text-left p-3 rounded-xl border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="font-mono text-xs font-bold">{t.code}</div>
                      <div className="text-sm font-semibold mt-0.5">{t.title}</div>
                      <div className="text-xs mt-1 opacity-70">
                        {t.owner.fullName} · Hạn {toVietnamDateKey(t.dueDate)} · {t.progressPct}%
                      </div>
                    </button>
                  ))}
                  {group.items.length === 0 && (
                    <div className="text-xs opacity-50 py-3 text-center">Trống</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* View 2: Gantt & Milestones */}
          {activeTab === 'gantt' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-bold">Mốc tiến độ của Tổ</h3>
                {detail.milestones.length === 0 ? (
                  <p className="text-xs opacity-60">
                    Chưa có mốc tiến độ nào được thiết lập.
                  </p>
                ) : (
                  detail.milestones.map((m) => (
                    <label
                      key={m.id}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={m.done}
                          disabled={!detail.permissions.canEditTeam}
                          onChange={() => toggleMilestone(m.id)}
                          className="w-4 h-4 accent-blue-600"
                        />
                        <span className={m.done ? 'line-through opacity-60' : 'font-medium'}>
                          {m.title}
                        </span>
                      </div>
                      <span className="text-xs font-mono opacity-75">{m.dueDate}</span>
                    </label>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold">Biểu đồ tiến độ nhiệm vụ trong Tổ</h3>
                {detail.tasks.map((t) => {
                  const meta = VISUAL_STATE_META[t.visualState];
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTask(t)}
                      className="w-full text-left p-3 rounded-xl border space-y-1.5 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex flex-wrap justify-between gap-2 text-xs sm:text-sm">
                        <span className="font-semibold">
                          {t.code} — {t.title}
                        </span>
                        <span className="font-mono text-xs opacity-75">
                          {toVietnamDateKey(t.startDate)} → {toVietnamDateKey(t.dueDate)}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full overflow-hidden bg-slate-500/20">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(5, t.progressPct)}%`,
                            backgroundColor: meta.hex,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* View 3: Wait TT Approval */}
          {activeTab === 'wait_tt' && (
            <div className="space-y-3">
              {detail.waitTtQueue.length === 0 ? (
                <div className="text-sm opacity-60 py-6 text-center">
                  Hiện không có nhiệm vụ nào đang chờ Tổ trưởng xác nhận.
                </div>
              ) : (
                detail.waitTtQueue.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTask(t)}
                    className="w-full text-left p-4 rounded-xl border border-teal-500/40 bg-teal-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400">
                        {t.code} · Chờ Tổ trưởng duyệt
                      </div>
                      <div className="font-semibold text-sm mt-0.5">{t.title}</div>
                      <div className="text-xs opacity-75 mt-0.5">
                        Chủ trì: {t.owner.fullName} · Hạn: {toVietnamDateKey(t.dueDate)}
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold flex items-center gap-1 self-start sm:self-center">
                      <IconCheck size={14} /> Xem &amp; Duyệt
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* View 4: List */}
          {activeTab === 'list' && (
            <div className="space-y-2.5">
              {detail.tasks.map((t) => {
                const meta = VISUAL_STATE_META[t.visualState];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTask(t)}
                    className="w-full text-left p-3.5 rounded-xl border border-l-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      borderLeftColor: meta.hex,
                    }}
                  >
                    <div>
                      <div className="font-semibold text-sm">
                        <span className="font-mono mr-2">{t.code}</span>
                        {t.title}
                      </div>
                      <div className="text-xs opacity-75 mt-0.5">
                        Chủ trì: {t.owner.fullName} · Hạn: {toVietnamDateKey(t.dueDate)} · Tiến độ: {t.progressPct}%
                      </div>
                    </div>
                    <span
                      className="text-xs font-semibold px-2.5 py-0.5 rounded-full border self-start sm:self-center shrink-0"
                      style={{
                        backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
                        color: theme === 'dark' ? meta.darkText : meta.lightText,
                        borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
                      }}
                    >
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* View 5: Kanban */}
          {activeTab === 'kanban' && (
            <div className="flex gap-3 overflow-x-auto pb-3 snap-x">
              {[
                { key: 'NOT_STARTED', label: 'Chưa bắt đầu' },
                { key: 'IN_PROGRESS', label: 'Đang xử lý' },
                { key: 'PAUSED', label: 'Tạm dừng' },
                { key: 'WAIT', label: 'Chờ TT / TP duyệt' },
                { key: 'COMPLETED', label: 'Hoàn thành' },
              ].map((col) => {
                const items = detail.tasks.filter((t) =>
                  col.key === 'WAIT'
                    ? t.status === 'WAIT_TT' || t.status === 'WAIT_TP'
                    : t.status === col.key,
                );
                return (
                  <div
                    key={col.key}
                    className="w-[270px] shrink-0 snap-start rounded-xl p-3 border space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="text-xs font-bold flex justify-between">
                      <span>{col.label}</span>
                      <span>{items.length}</span>
                    </div>
                    {items.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTask(t)}
                        className="w-full text-left p-2.5 rounded-lg border text-xs space-y-1 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="font-mono font-bold">{t.code}</div>
                        <div className="font-semibold text-sm leading-snug">{t.title}</div>
                        <div className="opacity-70">{t.owner.fullName} · {t.progressPct}%</div>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          {/* View 6: Activity Feed */}
          {activeTab === 'activity' && (
            <div className="space-y-2">
              {detail.activityFeed.map((a) => (
                <div
                  key={a.id}
                  className="p-3 rounded-xl border text-xs sm:text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex flex-wrap justify-between gap-2 font-semibold">
                    <span>
                      {a.actor.fullName} · <span className="font-mono">{a.taskCode}</span>
                    </span>
                    <span className="text-xs opacity-60">
                      {new Date(a.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="mt-0.5 opacity-90">{a.content}</div>
                </div>
              ))}
            </div>
          )}

          {/* View 7: Team Schedule */}
          {activeTab === 'schedule' && (
            <div className="space-y-2">
              <div className="text-xs opacity-70">
                Lịch công tác tuần bắt đầu {detail.weekStartDate} của các thành viên trong Tổ
              </div>
              {detail.teamSchedules.length === 0 ? (
                <div className="text-sm opacity-60 py-6 text-center">
                  Thành viên Tổ chưa đăng ký lịch tuần này.
                </div>
              ) : (
                detail.teamSchedules.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl border text-xs sm:text-sm flex flex-wrap justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div>
                      <strong>{s.user.fullName}</strong> — {s.content}
                    </div>
                    <span className="font-mono text-xs opacity-75">
                      {DAY_NAMES[s.dayOfWeek]} ({s.slot === 'AM' ? 'Sáng' : 'Chiều'})
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* View 8: Members */}
          {activeTab === 'members' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {detail.members.map((m) => (
                <div
                  key={m.id}
                  className="p-4 rounded-xl border space-y-1"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">{m.fullName}</span>
                    {m.id === detail.leaderId && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-500">
                        Tổ trưởng
                      </span>
                    )}
                  </div>
                  <div className="text-xs opacity-75">{m.officialTitle}</div>
                  {m.areaSummary && (
                    <div className="text-xs opacity-70">{m.areaSummary}</div>
                  )}
                  <div className="text-xs pt-1 font-medium">
                    Đang chủ trì: <strong>{m.ownedCount}</strong> · Hoàn thành:{' '}
                    <strong>{m.completedCount}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Team Modal */}
      {teamModalMode && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="surface-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {teamModalMode === 'create'
                  ? 'Tạo Tổ công tác mới (Điều 7.1)'
                  : 'Chỉnh sửa thông tin Tổ công tác'}
              </h3>
              <button
                type="button"
                onClick={() => setTeamModalMode(null)}
                className="p-1 cursor-pointer"
              >
                <IconX size={18} />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl border border-red-400/40 bg-red-500/10 text-red-500 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSaveTeam} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Tên Tổ công tác *</label>
                <input
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Loại Tổ</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <option value="REGULAR">Tổ thường xuyên</option>
                    <option value="PROJECT">Tổ chuyên đề / Dự án</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Tổ trưởng {teamModalMode === 'edit' && !detail?.permissions.canChangeLeader ? '(Chỉ TP được đổi)' : '*'}
                  </label>
                  <select
                    value={formLeaderId}
                    onChange={(e) => setFormLeaderId(e.target.value)}
                    disabled={
                      teamModalMode === 'edit' && !detail?.permissions.canChangeLeader
                    }
                    className="w-full px-3 py-2 rounded-xl border text-sm disabled:opacity-65"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.officialTitle})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {teamModalMode === 'edit' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Tiến độ tổng thể của Tổ: {formProgress}%
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={formProgress}
                    onChange={(e) => setFormProgress(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Mô tả nhiệm vụ Tổ</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Thành viên tham gia Tổ
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-2 rounded-xl border" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}>
                  {staff.map((s) => {
                    const checked =
                      formMemberIds.includes(s.id) || s.id === formLeaderId;
                    return (
                      <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer py-0.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={s.id === formLeaderId}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormMemberIds((prev) => [...prev, s.id]);
                            } else {
                              setFormMemberIds((prev) =>
                                prev.filter((id) => id !== s.id),
                              );
                            }
                          }}
                        />
                        <span>{s.fullName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTeamModalMode(null)}
                  className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingTeam}
                  className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer"
                >
                  {savingTeam ? 'Đang lưu...' : 'Lưu thông tin Tổ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <TaskModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        onCreated={() => {
          loadTeams();
          if (activeTeamId) loadDetail(activeTeamId);
        }}
        staff={staff}
        teams={teams}
      />

      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onUpdated={(updated) => {
          setSelectedTask(updated);
          loadTeams();
          if (activeTeamId) loadDetail(activeTeamId);
        }}
      />
    </div>
  );
}
