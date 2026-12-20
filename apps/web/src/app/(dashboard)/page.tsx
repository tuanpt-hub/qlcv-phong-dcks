'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  TASK_VISUAL_STATES,
  TaskVisualState,
  toVietnamDateKey,
  VISUAL_STATE_META,
} from '@qlcv/shared';
import { apiFetch, TaskItem } from '@/lib/api';
import { useTheme } from '@/components/ThemeProvider';
import { TaskDetailDrawer } from '@/components/TaskDetailDrawer';
import { IconAlert, IconCheck, IconClockZap, IconList } from '@/components/Icons';

interface DashboardData {
  totalVisible: number;
  totalActive: number;
  stateCounts: Record<TaskVisualState, number>;
  quickUpdateCounts: { GREEN: number; YELLOW: number; RED: number };
  pendingApprovalCount: number;
  pendingApprovals: TaskItem[];
  urgentTasks: TaskItem[];
}

export default function DashboardPage() {
  const { theme } = useTheme();
  const [data, setData] = useState<DashboardData | null>(null);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<DashboardData>('/views/dashboard');
    setData(res);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (!data) {
    return (
      <div className="p-6 text-sm" style={{ color: 'var(--text-muted)' }}>
        Đang tải bảng điều hành...
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Bảng điều hành</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Tổng hợp theo phạm vi thẩm quyền Quy chế làm việc tháng 12/2026
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/quick-update"
            className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-2"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <IconClockZap size={16} /> Cập nhật nhanh 16h30
          </Link>
          <Link
            href="/tasks"
            className="px-3.5 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-2"
          >
            <IconList size={16} /> Danh sách nhiệm vụ
          </Link>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Đang thực hiện (phạm vi xem)
          </div>
          <div className="text-2xl sm:text-3xl font-bold mt-1">{data.totalActive}</div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Tổng cộng {data.totalVisible} nhiệm vụ
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 border-l-4 border-l-red-500">
          <div className="text-xs font-medium text-red-500">Quá hạn / Sắp hạn ≤ 3 ngày</div>
          <div className="text-2xl sm:text-3xl font-bold mt-1">
            {data.stateCounts.OVERDUE}{' '}
            <span className="text-base font-semibold text-amber-500">
              / {data.stateCounts.DUE_SOON}
            </span>
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Cần ưu tiên đôn đốc xử lý
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 border-l-4 border-l-violet-500">
          <div className="text-xs font-medium text-violet-500">Chờ bạn xác nhận</div>
          <div className="text-2xl sm:text-3xl font-bold mt-1">
            {data.pendingApprovalCount}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Chờ TT: {data.stateCounts.WAIT_TT} · Chờ TP: {data.stateCounts.WAIT_TP}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 border-l-4 border-l-emerald-500">
          <div className="text-xs font-medium text-emerald-500">
            Cập nhật nhanh hôm nay (16h30)
          </div>
          <div className="flex items-center gap-3 mt-2 text-sm font-bold">
            <span className="text-emerald-500">Xanh: {data.quickUpdateCounts.GREEN}</span>
            <span className="text-amber-500">Vàng: {data.quickUpdateCounts.YELLOW}</span>
            <span className="text-red-500">Đỏ: {data.quickUpdateCounts.RED}</span>
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Theo Điều 12.1 Quy chế
          </div>
        </div>
      </div>

      {/* 7-State Quick Summary Strip */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <h2 className="text-sm font-bold mb-3">Phân bổ theo 7 trạng thái nhiệm vụ</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {TASK_VISUAL_STATES.map((st) => {
            const meta = VISUAL_STATE_META[st];
            return (
              <Link
                key={st}
                href={`/tasks?visualState=${st}`}
                className="p-3 rounded-xl border transition-transform hover:-translate-y-0.5"
                style={{
                  backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
                  borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
                }}
              >
                <div
                  className="text-xs font-semibold"
                  style={{ color: theme === 'dark' ? meta.darkText : meta.lightText }}
                >
                  {meta.label}
                </div>
                <div className="text-xl font-bold mt-1">{data.stateCounts[st]}</div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Two Action Panels */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
        {/* Pending Approvals */}
        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <IconCheck size={17} className="text-violet-500" />
              Nhiệm vụ chờ bạn xác nhận ({data.pendingApprovalCount})
            </h2>
          </div>
          {data.pendingApprovals.length === 0 ? (
            <p className="text-sm py-4" style={{ color: 'var(--text-muted)' }}>
              Hiện không có nhiệm vụ nào chờ bạn xác nhận.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.pendingApprovals.map((t) => {
                const meta = VISUAL_STATE_META[t.visualState];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTask(t)}
                    className="w-full text-left p-3.5 rounded-xl border cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-xs font-bold">{t.code}</span>
                      <span
                        className="text-xs font-semibold px-2 py-0.5 rounded-full border"
                        style={{
                          backgroundColor: theme === 'dark' ? meta.darkBg : meta.lightBg,
                          color: theme === 'dark' ? meta.darkText : meta.lightText,
                          borderColor: theme === 'dark' ? meta.darkBorder : meta.lightBorder,
                        }}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="text-sm font-semibold">{t.title}</div>
                    <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      Chủ trì: {t.owner.fullName} · Hạn: {toVietnamDateKey(t.dueDate)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Overdue / Due Soon / Blockers */}
        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <IconAlert size={17} className="text-red-500" />
            Cảnh báo Quá hạn, Sắp hạn & Vướng mắc ({data.urgentTasks.length})
          </h2>
          {data.urgentTasks.length === 0 ? (
            <p className="text-sm py-4" style={{ color: 'var(--text-muted)' }}>
              Không có nhiệm vụ quá hạn hoặc có vướng mắc.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.urgentTasks.map((t) => {
                const meta = VISUAL_STATE_META[t.visualState];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTask(t)}
                    className="w-full text-left p-3.5 rounded-xl border border-l-4 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      borderLeftColor: meta.hex,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-xs font-bold">{t.code}</span>
                      <span
                        className="text-xs font-semibold"
                        style={{ color: theme === 'dark' ? meta.darkText : meta.lightText }}
                      >
                        {meta.label} · Hạn {toVietnamDateKey(t.dueDate)}
                      </span>
                    </div>
                    <div className="text-sm font-semibold">{t.title}</div>
                    {t.hasBlocker && t.blockerNote && (
                      <div className="text-xs mt-1 text-red-500">
                        Vướng mắc: {t.blockerNote}
                      </div>
                    )}
                    <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      Chủ trì: {t.owner.fullName} · Tiến độ: {t.progressPct}%
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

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
