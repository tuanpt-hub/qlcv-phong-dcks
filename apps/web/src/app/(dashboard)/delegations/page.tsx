'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { LoadingState } from '@/components/LoadingState';
import { IconKey, IconShield } from '@/components/Icons';

interface DelegationItem {
  id: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  status: 'SCHEDULED' | 'ACTIVE' | 'REVOKED' | 'EXPIRED';
  revokedAt: string | null;
  permissions: {
    assign?: boolean;
    approve?: boolean;
    schedule?: boolean;
    reports?: boolean;
  };
  delegator: { id: string; fullName: string; officialTitle: string };
  delegatee: {
    id: string;
    fullName: string;
    officialTitle: string;
    areaSummary?: string | null;
  };
}

interface DelegationsResponse {
  items: DelegationItem[];
  eligibleDeputies: Array<{
    id: string;
    fullName: string;
    officialTitle: string;
    areaSummary: string | null;
  }>;
  canManage: boolean;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: 'Đang hiệu lực', cls: 'bg-violet-500/15 text-violet-500' },
  SCHEDULED: { label: 'Đã lên lịch', cls: 'bg-blue-500/15 text-blue-500' },
  REVOKED: { label: 'Đã hủy trước hạn', cls: 'bg-red-500/15 text-red-500' },
  EXPIRED: { label: 'Đã hết hạn', cls: 'bg-slate-500/15 text-slate-400' },
};

export default function DelegationsPage() {
  const { refreshUser } = useAuth();
  const [data, setData] = useState<DelegationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [delegateeId, setDelegateeId] = useState('');
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = useState(() =>
    new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 16),
  );
  const [reason, setReason] = useState('');
  const [perms, setPerms] = useState({
    assign: true,
    approve: true,
    schedule: true,
    reports: true,
  });

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<DelegationsResponse>('/delegations');
      setData(res);
      if (!delegateeId && res.eligibleDeputies[0]) {
        setDelegateeId(res.eligibleDeputies[0].id);
      }
      setError(null);
    } catch (err: any) {
      setError(err?.message ?? 'Không thể tải thông tin ủy quyền điều hành.');
    } finally {
      setLoading(false);
    }
  }, [delegateeId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/delegations', {
        method: 'POST',
        body: JSON.stringify({
          delegateeId,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          reason,
          permissions: perms,
        }),
      });
      setReason('');
      await load();
      await refreshUser();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể tạo ủy quyền.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!window.confirm('Chấm dứt ủy quyền điều hành ngay lập tức?')) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/delegations/${id}/revoke`, { method: 'POST' });
      await load();
      await refreshUser();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể hủy ủy quyền.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 w-full">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">
          Ủy quyền điều hành có thời hạn (Điều 5.7 Quy chế)
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Trưởng phòng chỉ được ủy quyền cho Phó Trưởng phòng · Mọi thao tác đều ghi nhãn &ldquo;Điều hành thay Trưởng phòng&rdquo;
        </p>
      </div>

      {/* Anti-escalation Guardrail Notice */}
      <div className="p-4 rounded-2xl border border-violet-500/35 bg-violet-500/10 text-xs sm:text-sm space-y-1">
        <div className="font-bold text-violet-600 dark:text-violet-400 flex items-center gap-1.5">
          <IconShield size={16} /> Quy tắc chặn cứng leo thang quyền (Server-Side RBAC)
        </div>
        <p>
          Phó Trưởng phòng được ủy quyền <strong>tuyệt đối không được</strong>: (1) Ủy quyền tiếp cho người khác; (2) Hủy ủy quyền; (3) Chỉ định hoặc thay đổi Tổ trưởng; (4) Hủy nhiệm vụ / xóa dữ liệu mỏ; (5) Truy cập khu vực Quản trị tài khoản &amp; Nhật ký hệ thống.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-400/40 bg-red-500/10 text-red-500 text-sm">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="surface-card rounded-2xl">
          <LoadingState compact />
        </div>
      )}

      {/* TP-Only Creation Form */}
      {data?.canManage && (
        <form
          onSubmit={handleCreate}
          className="surface-card rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-bold flex items-center gap-2">
            <IconKey size={18} /> Thiết lập ủy quyền điều hành mới (Chỉ Trưởng phòng)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Phó Trưởng phòng nhận ủy quyền *
              </label>
              <select
                value={delegateeId}
                onChange={(e) => setDelegateeId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {data.eligibleDeputies.map((pp) => (
                  <option key={pp.id} value={pp.id}>
                    {pp.fullName} ({pp.officialTitle})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Hiệu lực từ *</label>
              <input
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Đến thời điểm *</label>
              <input
                type="datetime-local"
                required
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Lý do ủy quyền *
            </label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: Trưởng phòng đi công tác tại Bộ Công Thương từ ngày ... đến ngày ..."
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </div>

          <div>
            <div className="text-xs font-semibold mb-2">
              Phạm vi quyền được ủy quyền (chọn cụ thể từng nhóm):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-sm">
              {[
                { key: 'assign', label: 'Giao việc & Nhập eOffice' },
                { key: 'approve', label: 'Duyệt hoàn thành cấp TP' },
                { key: 'schedule', label: 'Phê duyệt lịch tuần chung' },
                { key: 'reports', label: 'Xuất & ký duyệt báo cáo kỳ' },
              ].map((p) => (
                <label
                  key={p.key}
                  className="flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={(perms as any)[p.key]}
                    onChange={(e) =>
                      setPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-violet-600"
                  />
                  <span className="text-xs sm:text-sm font-medium">{p.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold btn-accent cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Đang kích hoạt...' : 'Kích hoạt ủy quyền điều hành'}
            </button>
          </div>
        </form>
      )}

      {/* Delegation History List */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold">
          Danh sách &amp; lịch sử ủy quyền ({data?.items.length ?? 0})
        </h2>
        {(data?.items ?? []).length === 0 ? (
          <div
            className="surface-card rounded-2xl p-6 text-center text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            Chưa có đợt ủy quyền điều hành nào được thiết lập.
          </div>
        ) : (
          (data?.items ?? []).map((item) => {
            const st = STATUS_META[item.status] ?? STATUS_META.EXPIRED;
            return (
              <div
                key={item.id}
                className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${st.cls}`}>
                      {st.label}
                    </span>
                    <span className="font-bold text-sm">
                      Phó TP {item.delegatee.fullName}
                    </span>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      (Ủy quyền bởi {item.delegator.fullName})
                    </span>
                  </div>
                  <div className="text-sm">{item.reason}</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Từ {new Date(item.startsAt).toLocaleString('vi-VN')} đến{' '}
                    {new Date(item.endsAt).toLocaleString('vi-VN')}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {item.permissions.assign && (
                      <span className="text-xs px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
                        Giao việc &amp; eOffice
                      </span>
                    )}
                    {item.permissions.approve && (
                      <span className="text-xs px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
                        Duyệt cấp TP
                      </span>
                    )}
                    {item.permissions.schedule && (
                      <span className="text-xs px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
                        Duyệt lịch tuần
                      </span>
                    )}
                    {item.permissions.reports && (
                      <span className="text-xs px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
                        Báo cáo kỳ
                      </span>
                    )}
                  </div>
                </div>

                {data?.canManage &&
                  (item.status === 'ACTIVE' || item.status === 'SCHEDULED') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRevoke(item.id)}
                      className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-red-500/40 text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                    >
                      Hủy trước hạn
                    </button>
                  )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
