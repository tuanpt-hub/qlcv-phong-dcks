'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toVietnamDateKey, VISUAL_STATE_META } from '@qlcv/shared';
import { apiFetch, TaskItem } from '@/lib/api';
import { useTheme } from '@/components/ThemeProvider';
import { TaskDetailDrawer } from '@/components/TaskDetailDrawer';
import { LoadingState } from '@/components/LoadingState';

interface MyTasksResponse {
  ownedActive: TaskItem[];
  coOwnedActive: TaskItem[];
  completed: TaskItem[];
  counts: {
    ownedActive: number;
    coOwnedActive: number;
    completed: number;
  };
}

export default function MyTasksPage() {
  const { theme } = useTheme();
  const [data, setData] = useState<MyTasksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'owned' | 'coOwned' | 'completed'>('owned');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<MyTasksResponse>('/views/my-tasks');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const list =
    tab === 'owned'
      ? (data?.ownedActive ?? [])
      : tab === 'coOwned'
        ? (data?.coOwnedActive ?? [])
        : (data?.completed ?? []);

  return (
    <div className="space-y-5 w-full">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">Việc của tôi</h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Phân tách rõ việc Chủ trì và Phối hợp · Việc phối hợp đã hoàn thành tự chuyển sang mục Đã hoàn thành
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'owned', label: `Chủ trì đang xử lý (${data?.counts.ownedActive ?? 0})` },
          { key: 'coOwned', label: `Phối hợp đang xử lý (${data?.counts.coOwnedActive ?? 0})` },
          { key: 'completed', label: `Đã hoàn thành (${data?.counts.completed ?? 0})` },
        ].map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as any)}
              className="px-4 py-2 rounded-xl text-sm font-semibold border cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        {loading && !data ? (
          <div className="surface-card rounded-2xl">
            <LoadingState compact />
          </div>
        ) : list.length === 0 ? (
          <div
            className="surface-card rounded-2xl p-8 text-center text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            Không có nhiệm vụ nào trong mục này.
          </div>
        ) : (
          list.map((t) => {
            const meta = VISUAL_STATE_META[t.visualState];
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTask(t)}
                className="w-full text-left surface-card rounded-2xl p-4 border-l-4 cursor-pointer space-y-1.5"
                style={{ borderLeftColor: meta.hex }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold">{t.code}</span>
                    <span className="text-xs px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
                      {tab === 'coOwned' ? 'Phối hợp' : tab === 'owned' ? 'Chủ trì' : 'Hoàn thành'}
                    </span>
                  </div>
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
                <div className="text-sm sm:text-base font-semibold">{t.title}</div>
                <div className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Tổ: {t.team?.name ?? 'Trực tiếp'} · Chủ trì: {t.owner.fullName} · Hạn:{' '}
                  {toVietnamDateKey(t.dueDate)} · Tiến độ: {t.progressPct}%
                </div>
              </button>
            );
          })
        )}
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
