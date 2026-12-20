'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { QuickUpdateColor, toVietnamDateKey } from '@qlcv/shared';
import { apiFetch, TaskItem } from '@/lib/api';
import { IconCheck } from '@/components/Icons';
import { LoadingState } from '@/components/LoadingState';

interface QuickUpdateResponse {
  items: TaskItem[];
  summary: { GREEN: number; YELLOW: number; RED: number; total: number };
}

const COLOR_STYLE: Record<
  QuickUpdateColor,
  { border: string; badgeBg: string; badgeText: string; label: string }
> = {
  GREEN: {
    border: '#10B981',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    badgeText: '#10B981',
    label: 'Đã cập nhật hôm nay',
  },
  YELLOW: {
    border: '#F59E0B',
    badgeBg: 'rgba(245, 158, 11, 0.14)',
    badgeText: '#F59E0B',
    label: 'Chưa cập nhật hôm nay',
  },
  RED: {
    border: '#EF4444',
    badgeBg: 'rgba(239, 68, 68, 0.14)',
    badgeText: '#EF4444',
    label: 'Quá ngày chưa cập nhật',
  },
};

export default function QuickUpdatePage() {
  const [data, setData] = useState<QuickUpdateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<
    Record<string, { progressPct: number; hasBlocker: boolean; blockerNote: string; note: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<QuickUpdateResponse>('/views/quick-update');
      setData(res);
      const nextDrafts: typeof drafts = {};
      for (const item of res.items) {
        nextDrafts[item.id] = {
          progressPct: item.progressPct,
          hasBlocker: item.hasBlocker,
          blockerNote: item.blockerNote ?? '',
          note: '',
        };
      }
      setDrafts(nextDrafts);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleSave = async (taskId: string) => {
    const d = drafts[taskId];
    if (!d) return;
    setSavingId(taskId);
    try {
      await apiFetch('/views/quick-update', {
        method: 'POST',
        body: JSON.stringify({
          taskId,
          progressPct: d.progressPct,
          hasBlocker: d.hasBlocker,
          blockerNote: d.blockerNote || null,
          note: d.note || null,
        }),
      });
      await load();
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5 w-full">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">
          Cập nhật nhanh tiến độ hằng ngày (trước 16h30)
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Điều 12.1 Quy chế: Xanh = đã cập nhật trong ngày · Vàng = chưa cập nhật trong ngày · Đỏ = sang ngày sau chưa cập nhật
        </p>
      </div>

      {/* 3-Color Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="surface-card rounded-2xl p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-semibold text-emerald-500">Đã cập nhật hôm nay</div>
          <div className="text-2xl font-bold mt-1">{data?.summary.GREEN ?? 0}</div>
        </div>
        <div className="surface-card rounded-2xl p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-semibold text-amber-500">Chưa cập nhật hôm nay</div>
          <div className="text-2xl font-bold mt-1">{data?.summary.YELLOW ?? 0}</div>
        </div>
        <div className="surface-card rounded-2xl p-4 border-l-4 border-l-red-500">
          <div className="text-xs font-semibold text-red-500">Quá ngày chưa cập nhật</div>
          <div className="text-2xl font-bold mt-1">{data?.summary.RED ?? 0}</div>
        </div>
      </div>

      <div className="space-y-3">
        {loading && !data ? (
          <div className="surface-card rounded-2xl">
            <LoadingState compact />
          </div>
        ) : (data?.items ?? []).length === 0 ? (
          <div
            className="surface-card rounded-2xl p-8 text-center text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            Bạn hiện không có nhiệm vụ chủ trì nào đang thực hiện cần cập nhật nhanh.
          </div>
        ) : (
          (data?.items ?? []).map((t) => {
            const st = COLOR_STYLE[t.quickUpdateColor];
            const d = drafts[t.id] ?? {
              progressPct: t.progressPct,
              hasBlocker: t.hasBlocker,
              blockerNote: t.blockerNote ?? '',
              note: '',
            };
            return (
              <div
                key={t.id}
                className="surface-card rounded-2xl p-4 sm:p-5 border-l-4 space-y-3"
                style={{ borderLeftColor: st.border }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold">{t.code}</span>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Hạn: {toVietnamDateKey(t.dueDate)}
                    </span>
                  </div>
                  <span
                    className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: st.badgeBg, color: st.badgeText }}
                  >
                    {st.label}
                  </span>
                </div>

                <div className="text-sm sm:text-base font-semibold">{t.title}</div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                  <div className="lg:col-span-4 flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={d.progressPct}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [t.id]: { ...d, progressPct: Number(e.target.value) },
                        }))
                      }
                      className="flex-1 accent-blue-600"
                    />
                    <span className="font-bold text-sm w-12 text-right">
                      {d.progressPct}%
                    </span>
                  </div>

                  <div className="lg:col-span-5">
                    <input
                      value={d.note}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [t.id]: { ...d, note: e.target.value },
                        }))
                      }
                      placeholder="Nội dung đã thực hiện hôm nay..."
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div className="lg:col-span-3 flex items-center justify-between lg:justify-end gap-3">
                    <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.hasBlocker}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [t.id]: { ...d, hasBlocker: e.target.checked },
                          }))
                        }
                      />
                      Có vướng mắc
                    </label>
                    <button
                      type="button"
                      disabled={savingId === t.id}
                      onClick={() => handleSave(t.id)}
                      className="px-3.5 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <IconCheck size={16} />
                      {savingId === t.id ? 'Đang lưu...' : 'Lưu'}
                    </button>
                  </div>
                </div>

                {d.hasBlocker && (
                  <input
                    value={d.blockerNote}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [t.id]: { ...d, blockerNote: e.target.value },
                      }))
                    }
                    placeholder="Nêu rõ khó khăn, vướng mắc để Trưởng phòng / Tổ trưởng tháo gỡ..."
                    className="w-full px-3 py-2 rounded-xl border border-red-400/50 text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
