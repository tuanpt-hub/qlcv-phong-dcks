'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

interface AuditItem {
  id: string;
  actorRole: string | null;
  onBehalfOfTp: boolean;
  action: string;
  resourceType: string;
  resourceId: string | null;
  outcome: 'ALLOWED' | 'DENIED' | 'FAILED';
  reason: string | null;
  createdAt: string;
  actor: { fullName: string; officialTitle: string; username: string } | null;
}

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('');

  useEffect(() => {
    setLoading(true);
    const qs = filter ? `?outcome=${filter}` : '';
    apiFetch<AuditItem[]>(`/audit${qs}`)
      .then((res) => {
        setLogs(res);
        setError(null);
      })
      .catch((err) => setError(err?.message ?? 'Không có quyền xem nhật ký hệ thống.'))
      .finally(() => setLoading(false));
  }, [filter]);

  return (
    <div className="space-y-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Nhật ký hệ thống bất biến (M01)</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Lưu vết toàn bộ truy cập, duyệt hoàn thành và các cảnh báo vượt thẩm quyền (HTTP 403)
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border text-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <option value="">Tất cả kết quả</option>
          <option value="ALLOWED">Hợp lệ (ALLOWED)</option>
          <option value="DENIED">Bị chặn vượt quyền (DENIED)</option>
          <option value="FAILED">Đăng nhập thất bại (FAILED)</option>
        </select>
      </div>

      {error ? (
        <div className="p-4 rounded-2xl border border-red-400/40 bg-red-500/10 text-red-500 text-sm">
          {error}
        </div>
      ) : loading ? (
        <div className="surface-card rounded-2xl">
          <LoadingState compact />
        </div>
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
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
                  <th className="py-3 px-3 whitespace-nowrap">Thời gian</th>
                  <th className="py-3 px-3 whitespace-nowrap">Cán bộ</th>
                  <th className="py-3 px-3 whitespace-nowrap">Hành động</th>
                  <th className="py-3 px-3 whitespace-nowrap">Kết quả</th>
                  <th className="py-3 px-3">Chi tiết / Căn cứ Quy chế</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr
                    key={l.id}
                    className="border-b"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap text-xs">
                      {new Date(l.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-semibold">
                        {l.actor?.fullName ?? 'Hệ thống'}
                      </span>{' '}
                      {l.actorRole && (
                        <span className="text-xs opacity-70">({l.actorRole})</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs whitespace-nowrap">
                      {l.action}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                          l.outcome === 'ALLOWED'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : l.outcome === 'DENIED'
                              ? 'bg-red-500/15 text-red-500'
                              : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {l.outcome}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs sm:text-sm">
                      {l.onBehalfOfTp && (
                        <span className="mr-1.5 text-violet-500 font-semibold">
                          [Ủy quyền TP]
                        </span>
                      )}
                      {l.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
