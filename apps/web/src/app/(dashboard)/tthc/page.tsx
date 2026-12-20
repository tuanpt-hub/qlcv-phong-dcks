'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  canDo,
  toVietnamDateKey,
  VISUAL_STATE_META,
} from '@qlcv/shared';
import { apiFetch, TaskItem } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { LoadingState } from '@/components/LoadingState';
import { useTheme } from '@/components/ThemeProvider';
import { TaskDetailDrawer } from '@/components/TaskDetailDrawer';
import {
  IconAlert,
  IconLayers,
  IconPause,
  IconPlay,
  IconX,
} from '@/components/Icons';

interface ProcedureItem {
  id: string;
  name: string;
  totalWorkingDays: number;
  steps: Array<{ order: number; name: string; workingDays: number }>;
}

interface TthcTaskItem extends TaskItem {
  currentStepIndex: number;
  computedSteps: Array<{
    order: number;
    name: string;
    workingDays: number;
    dueDate: string;
  }>;
  activePause: {
    id: string;
    startedAt: string;
    docNo: string;
    reason: string;
  } | null;
  activePauseCalendarDays: number;
  activePauseWorkingDays: number;
  isOver30DaysPauseWarning: boolean;
  isCompletenessCheckAlert: boolean;
}

interface TthcBoardResponse {
  procedures: ProcedureItem[];
  items: TthcTaskItem[];
  summary: {
    total: number;
    paused: number;
    completenessAlerts: number;
    over30DaysPaused: number;
  };
}

export default function TthcPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [procedureId, setProcedureId] = useState<string>('');
  const [data, setData] = useState<TthcBoardResponse | null>(null);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pauseModalTask, setPauseModalTask] = useState<TthcTaskItem | null>(null);
  const [pauseDocNo, setPauseDocNo] = useState('');
  const [pauseReason, setPauseReason] = useState('');
  const [pauseModalError, setPauseModalError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const qs = procedureId ? `?procedureId=${procedureId}` : '';
    const res = await apiFetch<TthcBoardResponse>(`/tthc/board${qs}`);
    setData(res);
  }, [procedureId]);

  useEffect(() => {
    load().catch((err: any) => {
      setError(err?.message ?? 'Không thể tải danh sách hồ sơ TTHC.');
    });
  }, [load]);

  const handleMoveStep = async (taskId: string, stepIndex: number) => {
    setBusyId(taskId);
    setError(null);
    try {
      await apiFetch(`/tthc/tasks/${taskId}/move-step`, {
        method: 'POST',
        body: JSON.stringify({ stepIndex }),
      });
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể chuyển bước hồ sơ TTHC.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pauseModalTask) return;
    setBusyId(pauseModalTask.id);
    setPauseModalError(null);
    try {
      await apiFetch(`/tthc/tasks/${pauseModalTask.id}/pause`, {
        method: 'POST',
        body: JSON.stringify({ docNo: pauseDocNo, reason: pauseReason }),
      });
      setPauseModalError(null);
      setPauseModalTask(null);
      setPauseDocNo('');
      setPauseReason('');
      await load();
    } catch (err: any) {
      setPauseModalError(err?.message ?? 'Không thể tạm dừng đồng hồ.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResume = async (taskId: string) => {
    setBusyId(taskId);
    setError(null);
    try {
      await apiFetch(`/tthc/tasks/${taskId}/resume`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể tiếp tục đồng hồ.');
    } finally {
      setBusyId(null);
    }
  };

  if (!data || !user) {
    if (error && !data) {
      return (
        <div className="surface-card rounded-2xl p-6 text-center space-y-3">
          <div className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</div>
          <button
            type="button"
            onClick={() => load().catch((err: any) => setError(err?.message ?? 'Không thể tải dữ liệu.'))}
            className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer"
          >
            Thử tải lại
          </button>
        </div>
      );
    }
    return <LoadingState />;
  }

  const columns = [
    {
      key: 'STEP_0',
      title: 'Bước 1 · Tiếp nhận & KT thành phần (Đ10.1)',
      items: data.items.filter(
        (i) =>
          (i.status === 'NOT_STARTED' || i.status === 'IN_PROGRESS') &&
          i.currentStepIndex === 0,
      ),
    },
    {
      key: 'STEP_1',
      title: 'Bước 2 · Thực địa / Hội đồng / Thẩm tra',
      items: data.items.filter(
        (i) =>
          (i.status === 'NOT_STARTED' || i.status === 'IN_PROGRESS') &&
          i.currentStepIndex === 1,
      ),
    },
    {
      key: 'STEP_2',
      title: 'Bước 3–4 · Thẩm định & Trình phê duyệt',
      items: data.items.filter(
        (i) =>
          (i.status === 'NOT_STARTED' || i.status === 'IN_PROGRESS') &&
          i.currentStepIndex >= 2,
      ),
    },
    {
      key: 'PAUSED',
      title: 'Đang tạm dừng đồng hồ',
      items: data.items.filter((i) => i.status === 'PAUSED'),
    },
    {
      key: 'APPROVAL_DONE',
      title: 'Chờ duyệt & Hoàn thành',
      items: data.items.filter(
        (i) =>
          i.status === 'WAIT_TT' ||
          i.status === 'WAIT_TP' ||
          i.status === 'COMPLETED',
      ),
    },
  ];

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <IconLayers size={22} /> Hồ sơ TTHC &amp; Tạm dừng đồng hồ (M07)
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Tính hạn theo ngày làm việc (trừ T7, CN, ngày lễ) · Kiểm tra thành phần 02 ngày lịch (Đ10.1) · Tạm dừng tự lùi hạn khi tiếp tục
          </p>
        </div>

        <select
          value={procedureId}
          onChange={(e) => setProcedureId(e.target.value)}
          className="px-3.5 py-2 rounded-xl border text-sm max-w-full sm:w-80"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <option value="">Tất cả 6 quy trình TTHC</option>
          {data.procedures.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.totalWorkingDays} ngày LV)
            </option>
          ))}
        </select>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card rounded-xl p-3.5">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Tổng hồ sơ TTHC</div>
          <div className="text-2xl font-bold mt-0.5">{data.summary.total}</div>
        </div>
        <div className="surface-card rounded-xl p-3.5 border-l-4 border-l-slate-500">
          <div className="text-xs font-semibold opacity-80">Đang tạm dừng đồng hồ</div>
          <div className="text-2xl font-bold mt-0.5">{data.summary.paused}</div>
        </div>
        <div className="surface-card rounded-xl p-3.5 border-l-4 border-l-amber-500">
          <div className="text-xs font-semibold text-amber-500">
            Cảnh báo KT hồ sơ ≥ 2 ngày (Đ10.1)
          </div>
          <div className="text-2xl font-bold mt-0.5">{data.summary.completenessAlerts}</div>
        </div>
        <div className="surface-card rounded-xl p-3.5 border-l-4 border-l-red-500">
          <div className="text-xs font-semibold text-red-500">Tạm dừng quá 30 ngày</div>
          <div className="text-2xl font-bold mt-0.5">{data.summary.over30DaysPaused}</div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-400/40 bg-red-500/10 text-red-500 text-sm">
          {error}
        </div>
      )}

      {/* Horizontal Snap-Scroll Kanban Columns */}
      <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory">
        {columns.map((col) => (
          <div
            key={col.key}
            className="surface-card rounded-2xl p-3.5 w-[315px] sm:w-[335px] shrink-0 snap-start flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-xs sm:text-sm font-bold">{col.title}</h2>
              <span
                className="text-xs font-bold px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                {col.items.length}
              </span>
            </div>

            <div className="space-y-3">
              {col.items.length === 0 ? (
                <div className="text-xs py-6 text-center opacity-50">
                  Chưa có hồ sơ ở cột này
                </div>
              ) : (
                col.items.map((item) => {
                  const meta = VISUAL_STATE_META[item.visualState];
                  const canEdit = canDo(user, 'edit_task_execution', {
                    ownerId: item.ownerId,
                    coOwnerIds: item.coOwnerIds,
                    teamId: item.teamId,
                    teamLeaderId: item.team?.leaderId ?? null,
                  }).allowed;
                  const maxStep = Math.max(0, item.computedSteps.length - 1);
                  const currentStepObj = item.computedSteps[item.currentStepIndex];

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl p-3.5 border border-l-4 space-y-2.5"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        borderLeftColor: meta.hex,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTask(item)}
                          className="font-mono text-xs font-bold hover:underline cursor-pointer"
                        >
                          {item.code}
                        </button>
                        <span
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-full border"
                          style={{
                            backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
                            color: theme === 'dark' ? meta.darkText : meta.lightText,
                            borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
                          }}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedTask(item)}
                        className="text-left text-sm font-semibold leading-snug hover:underline cursor-pointer block"
                      >
                        {item.title}
                      </button>

                      {item.oneStopCode && (
                        <div className="text-xs font-mono opacity-80">
                          Một cửa: {item.oneStopCode}
                        </div>
                      )}

                      {currentStepObj && (
                        <div className="text-xs p-2 rounded-lg border" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                          <div className="font-semibold">
                            Bước {item.currentStepIndex + 1}/{item.computedSteps.length}:{' '}
                            {currentStepObj.name}
                          </div>
                          <div className="opacity-70 mt-0.5">
                            Hạn bước: {currentStepObj.dueDate} · Hạn cuối: {toVietnamDateKey(item.dueDate)}
                          </div>
                        </div>
                      )}

                      {item.isCompletenessCheckAlert && (
                        <div className="text-xs text-amber-500 flex items-center gap-1 font-medium">
                          <IconAlert size={14} /> Quá 02 ngày kiểm tra thành phần (Đ10.1)
                        </div>
                      )}

                      {item.activePause && (
                        <div className="text-xs p-2 rounded-lg bg-slate-500/15 space-y-0.5">
                          <div className="font-semibold">
                            Tạm dừng theo VB: {item.activePause.docNo}
                          </div>
                          <div>{item.activePause.reason}</div>
                          <div className="opacity-75">
                            Đã dừng: {item.activePauseWorkingDays} ngày LV ({item.activePauseCalendarDays} ngày lịch)
                          </div>
                        </div>
                      )}

                      <div className="text-xs flex items-center justify-between opacity-80">
                        <span>{item.owner.fullName}</span>
                        <span className="font-bold">{item.progressPct}%</span>
                      </div>

                      {canEdit &&
                        (item.status === 'IN_PROGRESS' || item.status === 'NOT_STARTED') && (
                          <div className="flex flex-wrap gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                            {item.currentStepIndex > 0 && (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() =>
                                  handleMoveStep(item.id, item.currentStepIndex - 1)
                                }
                                className="px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                ← Bước trước
                              </button>
                            )}
                            {item.currentStepIndex < maxStep && (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() =>
                                  handleMoveStep(item.id, item.currentStepIndex + 1)
                                }
                                className="px-2.5 py-1 rounded-lg text-xs font-semibold btn-accent cursor-pointer"
                              >
                                Bước tiếp →
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => setPauseModalTask(item)}
                              className="px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1 cursor-pointer ml-auto"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <IconPause size={12} /> Tạm dừng
                            </button>
                          </div>
                        )}

                      {canEdit && item.status === 'PAUSED' && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleResume(item.id)}
                          className="w-full py-1.5 rounded-lg text-xs font-semibold btn-accent flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <IconPlay size={13} /> Tiếp tục đồng hồ (Tự lùi hạn ngày LV)
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Pause Clock Modal */}
      {pauseModalTask && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="surface-card w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Tạm dừng đồng hồ — {pauseModalTask.code}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPauseModalError(null);
                  setPauseModalTask(null);
                }}
                className="p-1 cursor-pointer"
              >
                <IconX size={18} />
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Khi tạm dừng, hồ sơ sẽ không bị tính quá hạn. Khi tiếp tục, hệ thống tự động cộng lùi hạn cuối đúng bằng số ngày làm việc đã tạm dừng (trừ T7, CN &amp; lễ).
            </p>
            {pauseModalError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start justify-between gap-2"
              >
                <span className="font-medium break-words">{pauseModalError}</span>
                <button
                  type="button"
                  onClick={() => setPauseModalError(null)}
                  className="p-0.5 cursor-pointer shrink-0"
                >
                  <IconX size={15} />
                </button>
              </div>
            )}
            <form onSubmit={handlePause} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Số, ký hiệu văn bản yêu cầu bổ sung / lấy ý kiến *
                </label>
                <input
                  required
                  value={pauseDocNo}
                  onChange={(e) => setPauseDocNo(e.target.value)}
                  placeholder="VD: 1588/SCT-ĐCKS"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Lý do tạm dừng đồng hồ *
                </label>
                <textarea
                  rows={3}
                  required
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  placeholder="Nêu rõ nội dung chờ doanh nghiệp bổ sung hoặc chờ ý kiến cơ quan phối hợp..."
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPauseModalTask(null)}
                  className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === pauseModalTask.id}
                  className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer"
                >
                  Xác nhận tạm dừng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
