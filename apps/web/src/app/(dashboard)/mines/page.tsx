'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toVietnamDateKey } from '@qlcv/shared';
import { apiFetch, downloadBinaryFile, StaffMember } from '@/lib/api';
import {
  IconAlert,
  IconDownload,
  IconEdit,
  IconMapPin,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUndo,
  IconX,
} from '@/components/Icons';

interface MineHistoryEntry {
  at: string;
  actorName: string;
  action: 'CREATE' | 'UPDATE' | 'UNDO';
  summary: string;
}

interface MineItem {
  id: string;
  name: string;
  mineralType: string;
  commune: string;
  areaHa: number | null;
  coordsVn2000: string | null;
  companyName: string | null;
  licenseNo: string | null;
  issuer: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  reserveTotal: string | null;
  reserveRemaining: string | null;
  capacityYear: string | null;
  grantMethod: string | null;
  status: string;
  ownerId: string | null;
  owner: { id: string; fullName: string; officialTitle: string } | null;
  updatedBy: { id: string; fullName: string } | null;
  updatedAt: string;
  daysUntilExpiry: number | null;
  isExpired: boolean;
  isExpiringSoon: boolean;
  history: MineHistoryEntry[];
}

interface MinesResponse {
  items: MineItem[];
  summary: { total: number; expiringSoon: number; expired: number };
  permissions: { canEdit: boolean; canDeleteUndo: boolean };
}

export default function MinesPage() {
  const [search, setSearch] = useState('');
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [data, setData] = useState<MinesResponse | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [historyMine, setHistoryMine] = useState<MineItem | null>(null);
  const [editingMine, setEditingMine] = useState<MineItem | 'NEW' | null>(null);
  const [form, setForm] = useState({
    name: '',
    mineralType: '',
    commune: '',
    areaHa: '',
    coordsVn2000: '',
    companyName: '',
    licenseNo: '',
    expiryDate: '',
    reserveTotal: '',
    reserveRemaining: '',
    capacityYear: '',
    status: 'DANG_HOAT_DONG',
    ownerId: '',
  });

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (expiringOnly) qs.set('expiringOnly', 'true');
    const qStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiFetch<MinesResponse>(`/mines${qStr}`);
    setData(res);
  }, [search, expiringOnly]);

  useEffect(() => {
    apiFetch<StaffMember[]>('/users')
      .then((u) => setStaff(u.filter((x) => x.systemRole !== 'LDS')))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const openModal = (target: MineItem | 'NEW') => {
    setError(null);
    if (target === 'NEW') {
      setForm({
        name: '',
        mineralType: 'Đất làm vật liệu san lấp',
        commune: '',
        areaHa: '',
        coordsVn2000: '',
        companyName: '',
        licenseNo: '',
        expiryDate: '',
        reserveTotal: '',
        reserveRemaining: '',
        capacityYear: '',
        status: 'DANG_HOAT_DONG',
        ownerId: staff[0]?.id ?? '',
      });
    } else {
      setForm({
        name: target.name,
        mineralType: target.mineralType,
        commune: target.commune,
        areaHa: target.areaHa !== null ? String(target.areaHa) : '',
        coordsVn2000: target.coordsVn2000 ?? '',
        companyName: target.companyName ?? '',
        licenseNo: target.licenseNo ?? '',
        expiryDate: target.expiryDate ? toVietnamDateKey(target.expiryDate) : '',
        reserveTotal: target.reserveTotal ?? '',
        reserveRemaining: target.reserveRemaining ?? '',
        capacityYear: target.capacityYear ?? '',
        status: target.status,
        ownerId: target.ownerId ?? '',
      });
    }
    setEditingMine(target);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        mineralType: form.mineralType,
        commune: form.commune,
        areaHa: form.areaHa ? Number(form.areaHa) : null,
        coordsVn2000: form.coordsVn2000 || null,
        companyName: form.companyName || null,
        licenseNo: form.licenseNo || null,
        expiryDate: form.expiryDate || null,
        reserveTotal: form.reserveTotal || null,
        reserveRemaining: form.reserveRemaining || null,
        capacityYear: form.capacityYear || null,
        status: form.status,
        ownerId: form.ownerId || null,
      };
      if (editingMine === 'NEW') {
        await apiFetch('/mines', { method: 'POST', body: JSON.stringify(payload) });
      } else if (editingMine) {
        await apiFetch(`/mines/${editingMine.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      setEditingMine(null);
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể lưu hồ sơ mỏ.');
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async (mine: MineItem) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/mines/${mine.id}/undo`, { method: 'POST' });
      setNotice(`Đã hoàn tác lần sửa gần nhất của "${mine.name}".`);
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể hoàn tác.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (mine: MineItem) => {
    if (!window.confirm(`Ẩn/xóa mềm hồ sơ mỏ "${mine.name}"?`)) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/mines/${mine.id}`, { method: 'DELETE' });
      setNotice(`Đã xóa mềm hồ sơ mỏ "${mine.name}".`);
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể xóa hồ sơ mỏ.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateReviewTask = async (mine: MineItem) => {
    setBusy(true);
    setError(null);
    try {
      const created = await apiFetch<{ code: string; title: string }>(
        `/mines/${mine.id}/create-review-task`,
        { method: 'POST' },
      );
      setNotice(`Đã tạo nhanh nhiệm vụ rà soát ${created.code}: ${created.title}`);
    } catch (err: any) {
      setError(err?.message ?? 'Không thể tạo nhiệm vụ rà soát.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <IconMapPin size={22} /> CSDL Mỏ khoáng sản dùng chung (Điều 14.2)
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Lưu vết lịch sử cũ → mới &amp; báo Trưởng phòng khi chỉnh sửa · Cảnh báo GP sắp hết hạn ≤ 6 tháng · Hoàn tác/xóa chỉ dành cho Trưởng phòng
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadBinaryFile(
                '/mines/export.xlsx',
                `CSDL_Mo_KhoangSan_${new Date().toISOString().slice(0, 10)}.xlsx`,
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
          {data?.permissions.canEdit && (
            <button
              type="button"
              onClick={() => openModal('NEW')}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer"
            >
              <IconPlus size={16} /> Thêm hồ sơ mỏ
            </button>
          )}
        </div>
      </div>

      {/* Summary & Search */}
      <div className="surface-card rounded-2xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1">
          <IconSearch
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 opacity-60"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên mỏ, xã/phường, loại khoáng sản, doanh nghiệp, số giấy phép..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border text-sm"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs sm:text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={expiringOnly}
              onChange={(e) => setExpiringOnly(e.target.checked)}
              className="w-4 h-4 accent-amber-500"
            />
            <span>
              Chỉ hiện GP sắp hết hạn ≤ 6 tháng ({(data?.summary.expiringSoon ?? 0) + (data?.summary.expired ?? 0)})
            </span>
          </label>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-sm">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl border border-red-400/40 bg-red-500/10 text-red-500 text-sm">
          {error}
        </div>
      )}

      {/* Desktop Proportional Table */}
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
                <th className="py-3 px-3 w-[25%]">Tên mỏ / Địa điểm</th>
                <th className="py-3 px-3 w-[20%]">Doanh nghiệp / Loại KS</th>
                <th className="py-3 px-3 whitespace-nowrap w-[12%]">Số GP &amp; Hạn</th>
                <th className="py-3 px-3 w-[15%]">Trữ lượng / Công suất</th>
                <th className="py-3 px-3 whitespace-nowrap w-[13%]">Theo dõi địa bàn</th>
                <th className="py-3 px-3 whitespace-nowrap w-[15%]">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {(data?.items ?? []).map((m) => (
                <tr
                  key={m.id}
                  className="border-b align-top"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: m.isExpired
                      ? 'rgba(239,68,68,0.08)'
                      : m.isExpiringSoon
                        ? 'rgba(245,158,11,0.08)'
                        : 'transparent',
                  }}
                >
                  <td className="py-3 px-3">
                    <div className="font-semibold">{m.name}</div>
                    <div className="text-xs opacity-75 mt-0.5">{m.commune}</div>
                    {m.coordsVn2000 && (
                      <div className="text-[11px] font-mono opacity-60">{m.coordsVn2000}</div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-medium">{m.companyName ?? '—'}</div>
                    <div className="text-xs opacity-75 mt-0.5">{m.mineralType}</div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="font-mono font-semibold text-xs">{m.licenseNo ?? '—'}</div>
                    <div className="text-xs mt-0.5">
                      {m.expiryDate ? toVietnamDateKey(m.expiryDate) : '—'}
                    </div>
                    {(m.isExpiringSoon || m.isExpired) && (
                      <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        <IconAlert size={11} />
                        {m.isExpired ? 'Đã hết hạn' : `Còn ${m.daysUntilExpiry} ngày`}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <div>Còn lại: <strong>{m.reserveRemaining ?? '—'}</strong></div>
                    <div className="opacity-75">CS: {m.capacityYear ?? '—'}</div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-xs">
                    <div className="font-semibold">{m.owner?.fullName ?? '—'}</div>
                    {m.updatedBy && (
                      <div className="opacity-65 mt-0.5">
                        Sửa cuối: {m.updatedBy.fullName}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="flex flex-wrap gap-1.5">
                      {data?.permissions.canEdit && (
                        <button
                          type="button"
                          onClick={() => openModal(m)}
                          title="Chỉnh sửa"
                          className="p-1.5 rounded-lg border cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <IconEdit size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setHistoryMine(m)}
                        className="px-2 py-1 rounded-lg border text-xs cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        Lịch sử ({m.history.length})
                      </button>
                      {(m.isExpiringSoon || m.isExpired) && data?.permissions.canEdit && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCreateReviewTask(m)}
                          className="px-2 py-1 rounded-lg text-xs font-semibold btn-accent cursor-pointer"
                        >
                          + NV rà soát
                        </button>
                      )}
                      {data?.permissions.canDeleteUndo && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUndo(m)}
                            title="Hoàn tác lần sửa gần nhất (Chỉ TP)"
                            className="p-1.5 rounded-lg border cursor-pointer text-amber-500"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <IconUndo size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(m)}
                            title="Xóa mềm hồ sơ mỏ (Chỉ TP)"
                            className="p-1.5 rounded-lg border cursor-pointer text-red-500"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <IconTrash size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile & Tablet Full-Text Cards */}
      <div className="lg:hidden space-y-3">
        {(data?.items ?? []).map((m) => (
          <div
            key={m.id}
            className="surface-card rounded-2xl p-4 space-y-2 border-l-4"
            style={{
              borderLeftColor: m.isExpired
                ? '#EF4444'
                : m.isExpiringSoon
                  ? '#F59E0B'
                  : '#2563EB',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm">{m.name}</div>
              <span className="font-mono text-xs">{m.licenseNo ?? '—'}</span>
            </div>
            <div className="text-xs space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
              <div>Địa điểm: {m.commune}</div>
              <div>Doanh nghiệp: {m.companyName ?? '—'} · Loại: {m.mineralType}</div>
              <div>
                Hết hạn GP:{' '}
                <strong>{m.expiryDate ? toVietnamDateKey(m.expiryDate) : '—'}</strong> · Trữ lượng còn:{' '}
                <strong>{m.reserveRemaining ?? '—'}</strong>
              </div>
              <div>Theo dõi: {m.owner?.fullName ?? '—'}</div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {data?.permissions.canEdit && (
                <button
                  type="button"
                  onClick={() => openModal(m)}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Chỉnh sửa
                </button>
              )}
              <button
                type="button"
                onClick={() => setHistoryMine(m)}
                className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Lịch sử ({m.history.length})
              </button>
              {(m.isExpiringSoon || m.isExpired) && data?.permissions.canEdit && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCreateReviewTask(m)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold btn-accent cursor-pointer"
                >
                  + Tạo NV rà soát
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Mine Modal */}
      {editingMine && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="surface-card w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingMine === 'NEW' ? 'Thêm mỏ khoáng sản mới' : `Cập nhật: ${editingMine.name}`}
              </h3>
              <button type="button" onClick={() => setEditingMine(null)} className="p-1 cursor-pointer">
                <IconX size={18} />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Tên mỏ *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Loại khoáng sản *</label>
                  <input
                    required
                    value={form.mineralType}
                    onChange={(e) => setForm({ ...form, mineralType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Xã/Phường, Địa bàn *</label>
                  <input
                    required
                    value={form.commune}
                    onChange={(e) => setForm({ ...form, commune: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Doanh nghiệp</label>
                  <input
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Số Giấy phép</label>
                  <input
                    value={form.licenseNo}
                    onChange={(e) => setForm({ ...form, licenseNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Ngày hết hạn GP</label>
                  <input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Cán bộ theo dõi địa bàn</label>
                  <select
                    value={form.ownerId}
                    onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="">— Chọn cán bộ —</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Trữ lượng còn lại</label>
                  <input
                    value={form.reserveRemaining}
                    onChange={(e) => setForm({ ...form, reserveRemaining: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Công suất/năm</label>
                  <input
                    value={form.capacityYear}
                    onChange={(e) => setForm({ ...form, capacityYear: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMine(null)}
                  className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer"
                >
                  {busy ? 'Đang lưu...' : 'Lưu & Ghi vết lịch sử'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyMine && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="surface-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[85vh] overflow-y-auto space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Lịch sử thay đổi: {historyMine.name}</h3>
              <button type="button" onClick={() => setHistoryMine(null)} className="p-1 cursor-pointer">
                <IconX size={18} />
              </button>
            </div>
            <div className="space-y-2">
              {historyMine.history.map((h, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl border text-xs sm:text-sm"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex justify-between font-semibold">
                    <span>{h.actorName} ({h.action})</span>
                    <span className="opacity-65">{new Date(h.at).toLocaleString('vi-VN')}</span>
                  </div>
                  <div className="mt-1 opacity-90">{h.summary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
