'use client';

import React, { useEffect, useState } from 'react';
import { canDo, toVietnamDateKey, VISUAL_STATE_META } from '@qlcv/shared';
import { apiFetch, StaffMember, TaskItem } from '@/lib/api';
import { useAuth } from './AuthProvider';
import { useTheme } from './ThemeProvider';
import { IconCheck, IconFileText, IconPause, IconPlay, IconStar, IconX } from './Icons';

interface TaskDetailDrawerProps {
  task: TaskItem | null;
  onClose: () => void;
  onUpdated: (updated: TaskItem) => void;
}

export function TaskDetailDrawer({
  task: taskProp,
  onClose,
  onUpdated,
}: TaskDetailDrawerProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [hydratedTask, setHydratedTask] = useState<TaskItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Co-owner editor state
  const [editingCoOwners, setEditingCoOwners] = useState(false);
  const [draftCoOwnerIds, setDraftCoOwnerIds] = useState<string[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<StaffMember[]>([]);

  // Pause clock form (M07)
  const [showPauseForm, setShowPauseForm] = useState(false);
  const [pauseDocNo, setPauseDocNo] = useState('');
  const [pauseReason, setPauseReason] = useState('');

  // Report Complete form (eOffice doc numbers — no file upload per PRD)
  const [docNo, setDocNo] = useState('');
  const [docDate, setDocDate] = useState(new Date().toISOString().slice(0, 10));
  const [docSummary, setDocSummary] = useState('');
  const [eofficeStatus, setEofficeStatus] = useState<'SUBMITTED_LDS' | 'ISSUED'>('SUBMITTED_LDS');

  // Approval / Return / Directive inputs
  const [ttNote, setTtNote] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [tpNote, setTpNote] = useState('');
  const [rating, setRating] = useState(5);
  const [logContent, setLogContent] = useState('');
  const [logType, setLogType] = useState<'COMMENT' | 'COORD_OPINION' | 'LDS_DIRECTIVE'>('COMMENT');

  useEffect(() => {
    if (!taskProp?.id) {
      setHydratedTask(null);
      return;
    }
    setEditingCoOwners(false);
    setDraftCoOwnerIds(taskProp.coOwnerIds ?? []);
    if (Array.isArray(taskProp.logs) && Array.isArray(taskProp.resultDocs)) {
      setHydratedTask(taskProp);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    apiFetch<TaskItem>(`/tasks/${taskProp.id}`)
      .then((full) => {
        if (!cancelled) setHydratedTask(full);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [taskProp?.id, taskProp?.coOwnerIds, taskProp?.logs, taskProp?.resultDocs]);

  useEffect(() => {
    if (!editingCoOwners || staffDirectory.length > 0) return;
    apiFetch<StaffMember[]>('/users')
      .then((list) => setStaffDirectory(list.filter((s) => s.systemRole !== 'LDS')))
      .catch(() => {});
  }, [editingCoOwners, staffDirectory.length]);

  const task =
    hydratedTask && taskProp && hydratedTask.id === taskProp.id
      ? hydratedTask
      : taskProp;

  if (!task || !user) return null;

  const meta = VISUAL_STATE_META[task.visualState];
  const isLocked = task.status === 'COMPLETED' || task.status === 'CANCELED';

  const canEdit =
    !isLocked &&
    canDo(user, 'edit_task_execution', {
      ownerId: task.ownerId,
      coOwnerIds: task.coOwnerIds,
      teamId: task.teamId,
      teamLeaderId: task.team?.leaderId ?? null,
    }).allowed;

  const canManageCoOwners =
    !isLocked &&
    (canDo(user, 'assign_any').allowed ||
      Boolean(task.teamId && user.ledTeamIds.includes(task.teamId)) ||
      task.ownerId === user.id);

  const canReport =
    (task.status === 'IN_PROGRESS' || task.status === 'NOT_STARTED') &&
    canDo(user, 'report_complete', {
      ownerId: task.ownerId,
      coOwnerIds: task.coOwnerIds,
    }).allowed;

  const canApproveTt =
    task.status === 'WAIT_TT' &&
    canDo(user, 'approve_tt', {
      teamId: task.teamId,
      teamLeaderId: task.team?.leaderId ?? null,
    }).allowed;

  const canApproveTp =
    task.status === 'WAIT_TP' &&
    canDo(user, 'approve_tp', { teamId: task.teamId }).allowed;

  const canCancel = !isLocked && canDo(user, 'cancel_task').allowed;
  const canLdsDirective = canDo(user, 'give_lds_directive').allowed;
  const canCoordOpinion = canDo(user, 'give_coord_opinion', {
    teamId: task.teamId,
    teamLeaderId: task.team?.leaderId ?? null,
  }).allowed;

  const checklist = Array.isArray(task.checklist) ? task.checklist : [];
  const allChecklistDone = checklist.every((c) => c.done);

  const runAction = async (fn: () => Promise<TaskItem>) => {
    setError(null);
    setBusy(true);
    try {
      const updated = await fn();
      setHydratedTask(updated);
      onUpdated(updated);
    } catch (err: any) {
      setError(err?.message ?? 'Thao tác thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCoOwners = () => {
    const clean = draftCoOwnerIds.filter((uid) => uid !== task.ownerId);
    runAction(async () => {
      const updated = await apiFetch<TaskItem>(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ coOwnerIds: clean }),
      });
      setEditingCoOwners(false);
      return updated;
    });
  };

  const toggleChecklistItem = (id: string) => {
    if (!canEdit) return;
    const next = checklist.map((c) =>
      c.id === id ? { ...c, done: !c.done } : c,
    );
    const donePct = next.length
      ? Math.round((next.filter((c) => c.done).length / next.length) * 100)
      : task.progressPct;
    runAction(() =>
      apiFetch<TaskItem>(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ checklist: next, progressPct: donePct }),
      }),
    );
  };

  const handleReportComplete = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(() =>
      apiFetch<TaskItem>(`/tasks/${task.id}/report-complete`, {
        method: 'POST',
        body: JSON.stringify({
          resultDocs: [
            { docNo, docDate, summary: docSummary, eofficeStatus },
          ],
        }),
      }),
    );
  };

  const handlePostLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logContent.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const effectiveType =
        user.systemRole === 'LDS' ? 'LDS_DIRECTIVE' : logType;
      await apiFetch(`/tasks/${task.id}/logs`, {
        method: 'POST',
        body: JSON.stringify({ logType: effectiveType, content: logContent }),
      });
      const refreshed = await apiFetch<TaskItem>(`/tasks/${task.id}`);
      setLogContent('');
      onUpdated(refreshed);
    } catch (err: any) {
      setError(err?.message ?? 'Không thể gửi ghi chú.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex justify-end items-end sm:items-stretch">
      <div
        className="w-full sm:max-w-2xl h-[92vh] sm:h-full overflow-y-auto p-5 sm:p-6 rounded-t-2xl sm:rounded-none border-l flex flex-col gap-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
                {task.code}
              </span>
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
              {task.returnedCount > 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-medium">
                  Trả lại {task.returnedCount} lần
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold leading-snug">
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg cursor-pointer shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <IconX size={20} />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl text-sm border border-red-400/40 bg-red-500/10 text-red-500">
            {error}
          </div>
        )}

        {/* Metadata Grid */}
        <div
          className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border text-xs sm:text-sm"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Chủ trì</div>
            <div className="font-semibold">{task.owner.fullName}</div>
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Hạn hoàn thành</div>
            <div className="font-semibold">{toVietnamDateKey(task.dueDate)}</div>
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Tiến độ</div>
            <div className="font-semibold">{task.progressPct}%</div>
          </div>
          <div className="col-span-2 sm:col-span-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Người phối hợp
              </div>
              {canManageCoOwners && !editingCoOwners && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftCoOwnerIds(task.coOwnerIds ?? []);
                    setEditingCoOwners(true);
                  }}
                  className="text-xs font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  {(task.coOwners?.length ?? task.coOwnerIds?.length ?? 0) > 0
                    ? 'Sửa người phối hợp'
                    : '+ Gán người phối hợp'}
                </button>
              )}
            </div>

            {!editingCoOwners ? (
              task.coOwners && task.coOwners.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {task.coOwners.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30"
                    >
                      {c.fullName}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
                  Chưa gán người phối hợp
                </div>
              )
            ) : (
              <div className="space-y-2 mt-1">
                <div
                  className="rounded-xl border p-2 max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {staffDirectory
                    .filter((s) => s.id !== task.ownerId)
                    .map((s) => {
                      const checked = draftCoOwnerIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer border ${
                            checked
                              ? 'bg-violet-500/12 border-violet-500/40 font-semibold text-violet-700 dark:text-violet-200'
                              : 'border-transparent hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setDraftCoOwnerIds((prev) =>
                                prev.includes(s.id)
                                  ? prev.filter((id) => id !== s.id)
                                  : [...prev, s.id],
                              )
                            }
                            className="rounded accent-violet-600 shrink-0"
                          />
                          <span className="truncate">
                            {s.fullName}{' '}
                            <span className="opacity-65 font-normal">({s.officialTitle})</span>
                          </span>
                        </label>
                      );
                    })}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setDraftCoOwnerIds(task.coOwnerIds ?? []);
                      setEditingCoOwners(false);
                    }}
                    className="px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveCoOwners}
                    className="px-3 py-1 rounded-lg text-xs font-semibold btn-accent cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'Đang lưu...' : 'Lưu phối hợp'}
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="col-span-2 sm:col-span-3">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Tổ công tác</div>
            <div className="font-medium">
              {task.team?.name ?? 'Nhiệm vụ trực tiếp (trình thẳng Trưởng phòng)'}
            </div>
          </div>
          {(task.docInNo || task.orgName) && (
            <div className="col-span-2 sm:col-span-3">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Văn bản đến / Đơn vị
              </div>
              <div className="font-medium">
                {[task.docInNo, task.orgName].filter(Boolean).join(' · ')}
              </div>
            </div>
          )}
        </div>

        {/* M07 Pause / Resume Clock Controls */}
        {canEdit &&
          (task.status === 'IN_PROGRESS' || task.status === 'NOT_STARTED') && (
            <div className="space-y-2">
              {!showPauseForm ? (
                <button
                  type="button"
                  onClick={() => setShowPauseForm(true)}
                  className="px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <IconPause size={14} /> Tạm dừng đồng hồ (chờ bổ sung / ý kiến)
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(async () => {
                      await apiFetch(`/tthc/tasks/${task.id}/pause`, {
                        method: 'POST',
                        body: JSON.stringify({
                          docNo: pauseDocNo,
                          reason: pauseReason,
                        }),
                      });
                      setShowPauseForm(false);
                      setPauseDocNo('');
                      setPauseReason('');
                      return apiFetch<TaskItem>(`/tasks/${task.id}`);
                    });
                  }}
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="text-xs font-bold">
                    Tạm dừng đồng hồ ({task.type === 'TTHC' ? 'lùi theo ngày làm việc' : 'lùi theo ngày lịch'})
                  </div>
                  <input
                    required
                    value={pauseDocNo}
                    onChange={(e) => setPauseDocNo(e.target.value)}
                    placeholder="Số, ký hiệu văn bản tạm dừng *"
                    className="w-full px-3 py-1.5 rounded-lg border text-sm"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  />
                  <input
                    required
                    value={pauseReason}
                    onChange={(e) => setPauseReason(e.target.value)}
                    placeholder="Lý do tạm dừng đồng hồ *"
                    className="w-full px-3 py-1.5 rounded-lg border text-sm"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPauseForm(false)}
                      className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold btn-accent cursor-pointer"
                    >
                      Xác nhận tạm dừng
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

        {canEdit && task.status === 'PAUSED' && (
          <div className="p-3.5 rounded-xl border border-slate-500/40 bg-slate-500/10 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs sm:text-sm font-medium">
              Nhiệm vụ đang <strong>Tạm dừng đồng hồ</strong> (không tính quá hạn).
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(async () => {
                  await apiFetch(`/tthc/tasks/${task.id}/resume`, {
                    method: 'POST',
                    body: JSON.stringify({}),
                  });
                  return apiFetch<TaskItem>(`/tasks/${task.id}`);
                })
              }
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer"
            >
              <IconPlay size={14} /> Tiếp tục đồng hồ (Tự lùi hạn)
            </button>
          </div>
        )}

        {/* Checklist */}
        {checklist.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold">
              Checklist thực hiện ({checklist.filter((c) => c.done).length}/{checklist.length})
            </h3>
            <div className="space-y-1.5">
              {checklist.map((item) => (
                <label
                  key={item.id}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-sm ${
                    canEdit ? 'cursor-pointer' : 'opacity-80'
                  }`}
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={item.done}
                    disabled={!canEdit || busy}
                    onChange={() => toggleChecklistItem(item.id)}
                    className="mt-0.5 w-4 h-4 accent-blue-600"
                  />
                  <span className={item.done ? 'line-through opacity-70' : ''}>
                    {item.text}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Existing eOffice Result Docs */}
        {(task.resultDocs ?? []).length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <IconFileText size={16} /> Văn bản kết quả trên eOffice (không tải tệp)
            </h3>
            {(task.resultDocs ?? []).map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span>Số: {d.docNo}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-500">
                    {d.eofficeStatus === 'ISSUED' ? 'Đã ban hành' : 'Đã trình LĐ Sở ký'}
                  </span>
                </div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  Ngày {toVietnamDateKey(d.docDate)} — {d.summary}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Action 1: Owner Reports Complete */}
        {canReport && (
          <form
            onSubmit={handleReportComplete}
            className="p-4 rounded-xl border space-y-3"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h3 className="text-sm font-bold">
              Báo cáo hoàn thành bằng số văn bản eOffice (Điều 11)
            </h3>
            {!allChecklistDone && (
              <p className="text-xs text-amber-500">
                Cần tích hoàn thành 100% checklist trước khi gửi báo cáo hoàn thành.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                value={docNo}
                onChange={(e) => setDocNo(e.target.value)}
                placeholder="Số, ký hiệu VB (VD: 415/TTr-SCT)"
                className="px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <input
                required
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </div>
            <input
              required
              value={docSummary}
              onChange={(e) => setDocSummary(e.target.value)}
              placeholder="Trích yếu văn bản kết quả trên eOffice..."
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={eofficeStatus}
                onChange={(e) => setEofficeStatus(e.target.value as any)}
                className="px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="SUBMITTED_LDS">Đã trình Lãnh đạo Sở ký</option>
                <option value="ISSUED">Đã ban hành chính thức</option>
              </select>
              <button
                type="submit"
                disabled={busy || !allChecklistDone}
                className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer disabled:opacity-50"
              >
                Gửi báo cáo hoàn thành
              </button>
            </div>
          </form>
        )}

        {/* Action 2: Tổ trưởng Approval / Return */}
        {canApproveTt && (
          <div className="p-4 rounded-xl border border-teal-500/40 bg-teal-500/10 space-y-3">
            <h3 className="text-sm font-bold text-teal-600 dark:text-teal-400">
              Xác nhận cấp Tổ trưởng (Điều 7.4 & 11.2)
            </h3>
            <input
              value={ttNote}
              onChange={(e) => setTtNote(e.target.value)}
              placeholder="Nhận xét của Tổ trưởng khi trình Trưởng phòng..."
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(() =>
                    apiFetch<TaskItem>(`/tasks/${task.id}/approve-tt`, {
                      method: 'POST',
                      body: JSON.stringify({ ttNote }),
                    }),
                  )
                }
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-teal-600 text-white cursor-pointer flex items-center gap-1.5"
              >
                <IconCheck size={16} /> Xác nhận & Trình Trưởng phòng
              </button>
            </div>
            <div className="pt-2 border-t border-teal-500/20 flex flex-col sm:flex-row gap-2">
              <input
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Lý do trả lại chuyên viên (giữ nguyên hạn)..."
                className="flex-1 px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <button
                type="button"
                disabled={busy || returnReason.trim().length < 3}
                onClick={() =>
                  runAction(() =>
                    apiFetch<TaskItem>(`/tasks/${task.id}/return-tt`, {
                      method: 'POST',
                      body: JSON.stringify({ reason: returnReason }),
                    }),
                  )
                }
                className="px-3.5 py-2 rounded-xl text-sm font-semibold bg-amber-600 text-white cursor-pointer disabled:opacity-50"
              >
                Trả lại
              </button>
            </div>
          </div>
        )}

        {/* Action 3: Trưởng phòng Final Approval (1-5★) / Return */}
        {canApproveTp && (
          <div className="p-4 rounded-xl border border-violet-500/40 bg-violet-500/10 space-y-3">
            <h3 className="text-sm font-bold text-violet-600 dark:text-violet-400">
              Trưởng phòng xác nhận hoàn thành & Chấm chất lượng (Điều 5.4 & 12.3)
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Đánh giá chất lượng:</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 text-amber-400 cursor-pointer"
                  >
                    <IconStar size={20} filled={star <= rating} />
                  </button>
                ))}
              </div>
              <span className="text-xs font-semibold">{rating}/5</span>
            </div>
            <input
              value={tpNote}
              onChange={(e) => setTpNote(e.target.value)}
              placeholder="Nhận xét của Trưởng phòng..."
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(() =>
                    apiFetch<TaskItem>(`/tasks/${task.id}/approve-tp`, {
                      method: 'POST',
                      body: JSON.stringify({ qualityRating: rating, tpNote }),
                    }),
                  )
                }
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-violet-600 text-white cursor-pointer flex items-center gap-1.5"
              >
                <IconCheck size={16} /> Xác nhận HOÀN THÀNH & Khóa việc
              </button>
            </div>
            <div className="pt-2 border-t border-violet-500/20 flex flex-col sm:flex-row gap-2">
              <input
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Lý do trả lại chỉnh sửa (giữ nguyên hạn)..."
                className="flex-1 px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <button
                type="button"
                disabled={busy || returnReason.trim().length < 3}
                onClick={() =>
                  runAction(() =>
                    apiFetch<TaskItem>(`/tasks/${task.id}/return-tp`, {
                      method: 'POST',
                      body: JSON.stringify({ reason: returnReason }),
                    }),
                  )
                }
                className="px-3.5 py-2 rounded-xl text-sm font-semibold bg-amber-600 text-white cursor-pointer disabled:opacity-50"
              >
                Trả lại
              </button>
            </div>
          </div>
        )}

        {/* Logs, Coordination Opinion (24h), & LDS Directive (Điều 15) */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold">
            Trao đổi, Ý kiến phối hợp 24h & Chỉ đạo
          </h3>

          <form onSubmit={handlePostLog} className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {user.systemRole === 'LDS' ? (
                <span className="text-xs px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-500 font-semibold">
                  Ý kiến chỉ đạo của Lãnh đạo Sở (Điều 15)
                </span>
              ) : (
                <select
                  value={logType}
                  onChange={(e) => setLogType(e.target.value as any)}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <option value="COMMENT">Trao đổi công việc</option>
                  {canCoordOpinion && (
                    <option value="COORD_OPINION">Ý kiến phối hợp / kiểm soát 24h</option>
                  )}
                  {canLdsDirective && (
                    <option value="LDS_DIRECTIVE">Ý kiến chỉ đạo Lãnh đạo</option>
                  )}
                </select>
              )}
            </div>
            <div className="flex gap-2">
              <input
                value={logContent}
                onChange={(e) => setLogContent(e.target.value)}
                placeholder={
                  user.systemRole === 'LDS'
                    ? 'Nhập ý kiến chỉ đạo cho Phòng ĐCKS...'
                    : 'Nhập nội dung trao đổi hoặc ý kiến phối hợp...'
                }
                className="flex-1 px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <button
                type="submit"
                disabled={busy || !logContent.trim()}
                className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer disabled:opacity-50"
              >
                Gửi
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {loadingDetail && !task.logs && (
              <div className="text-xs italic py-2" style={{ color: 'var(--text-muted)' }}>
                Đang tải lịch sử xử lý...
              </div>
            )}
            {(task.logs ?? []).map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl border text-xs sm:text-sm"
                style={{
                  backgroundColor:
                    log.logType === 'LDS_DIRECTIVE'
                      ? 'rgba(59, 130, 246, 0.08)'
                      : 'var(--bg-subtle)',
                  borderColor:
                    log.logType === 'LDS_DIRECTIVE'
                      ? 'rgba(59, 130, 246, 0.35)'
                      : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold">
                    {log.actor.fullName}{' '}
                    <span className="font-normal opacity-70">
                      ({log.actor.officialTitle})
                    </span>
                  </span>
                  <span className="text-xs opacity-60">
                    {new Date(log.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>
                <p style={{ color: 'var(--text-secondary)' }}>{log.content}</p>
              </div>
            ))}
          </div>
        </div>

        {/* TP-Only Cancel */}
        {canCancel && (
          <div className="pt-3 border-t flex justify-end" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const reason = window.prompt('Nhập lý do hủy nhiệm vụ (mã NV không tái sử dụng):');
                if (reason && reason.trim().length >= 3) {
                  runAction(() =>
                    apiFetch<TaskItem>(`/tasks/${task.id}/cancel`, {
                      method: 'POST',
                      body: JSON.stringify({ cancelReason: reason }),
                    }),
                  );
                }
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-red-500/40 text-red-500 hover:bg-red-500/10 cursor-pointer"
            >
              Hủy nhiệm vụ (Chỉ Trưởng phòng)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
