'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, downloadBinaryFile } from '@/lib/api';
import { IconBarChart, IconDownload, IconFileText, IconStar } from '@/components/Icons';
import { LoadingState } from '@/components/LoadingState';

interface StaffMetric {
  userId: string;
  fullName: string;
  officialTitle: string;
  areaSummary: string | null;
  totalOwned: number;
  totalCoOwned: number;
  completedCount: number;
  onTimeCount: number;
  onTimeRatePct: number;
  overdueCount: number;
  avgQualityRating: number | null;
  returnedCount: number;
  activeCount: number;
  updatedTodayCount: number;
}

interface ReportSummaryResponse {
  generatedAt: string;
  disclaimer: string;
  allowedTitles: string[];
  totals: {
    staffCount: number;
    totalTasks: number;
    completedTasks: number;
    onTimeTasks: number;
    overdueTasks: number;
  };
  staffMetrics: StaffMetric[];
}

export default function ReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<ReportSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const buildQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    return qs.toString() ? `?${qs.toString()}` : '';
  }, [from, to]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ReportSummaryResponse>(
        `/reports/summary${buildQuery()}`,
      );
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <IconBarChart size={22} /> Báo cáo kỳ &amp; Đánh giá xếp loại cuối năm (M09)
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Bảng đánh giá chỉ hiển thị 03 chức danh hành chính chính thức: Trưởng phòng, Phó trưởng phòng, Chuyên viên
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadBinaryFile(
                `/reports/export.xlsx${buildQuery()}`,
                `BaoCao_DanhGia_Phong_DCKS_${new Date().toISOString().slice(0, 10)}.xlsx`,
              )
            }
            className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <IconDownload size={16} /> Xuất Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadBinaryFile(
                `/reports/export.docx${buildQuery()}`,
                `BaoCao_TongHop_Phong_DCKS_${new Date().toISOString().slice(0, 10)}.docx`,
              )
            }
            className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer"
          >
            <IconFileText size={16} /> Xuất Word (.docx)
          </button>
        </div>
      </div>

      {/* Period Filter */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold text-xs uppercase" style={{ color: 'var(--text-muted)' }}>
          Kỳ báo cáo:
        </span>
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="px-3 py-1.5 rounded-xl border text-sm"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        />
        <span>→</span>
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="px-3 py-1.5 rounded-xl border text-sm"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        />
        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
            }}
            className="text-xs underline cursor-pointer"
          >
            Xem toàn kỳ
          </button>
        )}
      </div>

      {loading && !data && (
        <div className="surface-card rounded-2xl">
          <LoadingState compact />
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="surface-card rounded-xl p-4">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Số cán bộ trong báo cáo</div>
              <div className="text-2xl font-bold mt-0.5">{data.totals.staffCount}</div>
            </div>
            <div className="surface-card rounded-xl p-4">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Tổng nhiệm vụ chủ trì</div>
              <div className="text-2xl font-bold mt-0.5">{data.totals.totalTasks}</div>
            </div>
            <div className="surface-card rounded-xl p-4 border-l-4 border-l-emerald-500">
              <div className="text-xs text-emerald-500 font-semibold">Đã hoàn thành / Đúng hạn</div>
              <div className="text-2xl font-bold mt-0.5">
                {data.totals.completedTasks}{' '}
                <span className="text-base font-medium opacity-75">
                  ({data.totals.onTimeTasks} đúng hạn)
                </span>
              </div>
            </div>
            <div className="surface-card rounded-xl p-4 border-l-4 border-l-red-500">
              <div className="text-xs text-red-500 font-semibold">Đang quá hạn</div>
              <div className="text-2xl font-bold mt-0.5">{data.totals.overdueTasks}</div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-500/10 text-xs sm:text-sm">
            {data.disclaimer}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr
                    className="border-b text-xs uppercase"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="py-3 px-3">Họ và tên</th>
                    <th className="py-3 px-3 whitespace-nowrap">Chức danh</th>
                    <th className="py-3 px-3 text-center">Chủ trì</th>
                    <th className="py-3 px-3 text-center">Phối hợp</th>
                    <th className="py-3 px-3 text-center">Hoàn thành</th>
                    <th className="py-3 px-3 text-center">Tỷ lệ đúng hạn</th>
                    <th className="py-3 px-3 text-center">Quá hạn</th>
                    <th className="py-3 px-3 text-center">Trả lại</th>
                    <th className="py-3 px-3 text-center">Chất lượng TB</th>
                  </tr>
                </thead>
                <tbody>
                  {data.staffMetrics.map((s) => (
                    <tr
                      key={s.userId}
                      className="border-b"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3 px-3">
                        <div className="font-semibold">{s.fullName}</div>
                        {s.areaSummary && (
                          <div className="text-xs opacity-65 max-w-xs truncate" title={s.areaSummary}>
                            {s.areaSummary}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full border" style={{ borderColor: 'var(--border-subtle)' }}>
                          {s.officialTitle}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-bold">{s.totalOwned}</td>
                      <td className="py-3 px-3 text-center">{s.totalCoOwned}</td>
                      <td className="py-3 px-3 text-center text-blue-500 font-bold">
                        {s.completedCount}
                      </td>
                      <td className="py-3 px-3 text-center font-semibold text-emerald-500">
                        {s.onTimeRatePct}%
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-red-500">
                        {s.overdueCount}
                      </td>
                      <td className="py-3 px-3 text-center">{s.returnedCount}</td>
                      <td className="py-3 px-3 text-center">
                        {s.avgQualityRating !== null ? (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-500">
                            {s.avgQualityRating} <IconStar size={14} filled />
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="lg:hidden space-y-3">
            {data.staffMetrics.map((s) => (
              <div key={s.userId} className="surface-card rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm">{s.fullName}</span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full border" style={{ borderColor: 'var(--border-subtle)' }}>
                    {s.officialTitle}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                  <div>Chủ trì: <strong>{s.totalOwned}</strong></div>
                  <div>Hoàn thành: <strong className="text-blue-500">{s.completedCount}</strong></div>
                  <div>Đúng hạn: <strong className="text-emerald-500">{s.onTimeRatePct}%</strong></div>
                  <div>Phối hợp: <strong>{s.totalCoOwned}</strong></div>
                  <div>Quá hạn: <strong className="text-red-500">{s.overdueCount}</strong></div>
                  <div>Chất lượng: <strong>{s.avgQualityRating ?? '—'}★</strong></div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
