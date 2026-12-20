'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ACTION_CATALOG,
  ActionCode,
  canDo,
  OfficialTitle,
  SystemRole,
} from '@qlcv/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import {
  IconCheck,
  IconEdit,
  IconKey,
  IconLock,
  IconPlus,
  IconSearch,
  IconShield,
  IconUserCog,
  IconX,
} from '@/components/Icons';

interface AdminUserRow {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phoneZalo: string | null;
  systemRole: SystemRole;
  officialTitle: OfficialTitle;
  areaSummary: string | null;
  communesList: string | null;
  isActive: boolean;
  isLockedOut: boolean;
  failedLoginCount: number;
  permissionOverrides: Partial<Record<ActionCode, boolean>>;
  customOverrideCount: number;
  ledTeamIds: string[];
  ledTeamNames: string[];
  memberTeamIds: string[];
  ownedTaskCount: number;
}

interface AdminUsersResponse {
  items: AdminUserRow[];
  teams: Array<{ id: string; name: string; leaderId: string }>;
  summary: {
    total: number;
    active: number;
    disabled: number;
    withCustomPermissions: number;
  };
}

const ROLE_LABELS: Record<SystemRole, string> = {
  TP: 'Trưởng phòng',
  PP: 'Phó trưởng phòng',
  CV: 'Chuyên viên',
  LDS: 'Lãnh đạo Sở',
  ADMIN: 'Quản trị hệ thống',
};

const DEFAULT_TITLE_FOR_ROLE: Record<SystemRole, OfficialTitle> = {
  TP: 'Trưởng phòng',
  PP: 'Phó trưởng phòng',
  CV: 'Chuyên viên',
  LDS: 'Lãnh đạo Sở',
  ADMIN: 'Chuyên viên',
};

export default function AdminUsersPage() {
  const { user: currentUser, refreshUser } = useAuth();
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [showDisabled, setShowDisabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Create / Edit modal state
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [modalTab, setModalTab] = useState<'profile' | 'permissions'>('profile');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    username: '',
    password: '',
    fullName: '',
    email: '',
    phoneZalo: '',
    systemRole: 'CV' as SystemRole,
    officialTitle: 'Chuyên viên' as OfficialTitle,
    areaSummary: '',
    memberTeamIds: [] as string[],
    permissionOverrides: {} as Record<string, boolean>,
  });

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<AdminUsersResponse>('/users/admin');
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err?.message ?? 'Bạn không có quyền truy cập khu vực Quản trị người dùng.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const groupedActions = useMemo(() => {
    const map = new Map<string, typeof ACTION_CATALOG>();
    for (const item of ACTION_CATALOG) {
      const arr = map.get(item.group) ?? [];
      arr.push(item);
      map.set(item.group, arr);
    }
    return Array.from(map.entries());
  }, []);

  const filteredItems = useMemo(() => {
    return (data?.items ?? []).filter((u) => {
      if (!showDisabled && !u.isActive) return false;
      if (roleFilter && u.systemRole !== roleFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.areaSummary ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, showDisabled, roleFilter, search]);

  const openCreate = () => {
    setError(null);
    setModalError(null);
    setNotice(null);
    setEditingId(null);
    setModalTab('profile');
    setForm({
      username: '',
      password: '',
      fullName: '',
      email: '',
      phoneZalo: '',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: '',
      memberTeamIds: [],
      permissionOverrides: {},
    });
    setModalMode('create');
  };

  const openEdit = (u: AdminUserRow, initialTab: 'profile' | 'permissions' = 'profile') => {
    setError(null);
    setModalError(null);
    setNotice(null);
    setEditingId(u.id);
    setModalTab(initialTab);
    setForm({
      username: u.username,
      password: '',
      fullName: u.fullName,
      email: u.email,
      phoneZalo: u.phoneZalo ?? '',
      systemRole: u.systemRole,
      officialTitle: u.officialTitle,
      areaSummary: u.areaSummary ?? '',
      memberTeamIds: u.memberTeamIds,
      permissionOverrides: { ...(u.permissionOverrides ?? {}) } as Record<string, boolean>,
    });
    setModalMode('edit');
  };

  const getRoleDefaultAllowed = (actionCode: ActionCode) => {
    return canDo(
      {
        id: editingId ?? 'preview-user',
        systemRole: form.systemRole,
        ledTeamIds: [],
        memberTeamIds: form.memberTeamIds,
        activeDelegation: null,
        permissionOverrides: null,
      },
      actionCode,
      { ownerId: editingId ?? 'preview-user' },
    ).allowed;
  };

  const setOverrideState = (code: ActionCode, mode: 'default' | 'allow' | 'deny') => {
    setForm((prev) => {
      const next = { ...prev.permissionOverrides };
      if (mode === 'default') delete next[code];
      else next[code] = mode === 'allow';
      return { ...prev, permissionOverrides: next };
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setModalError(null);
    try {
      if (modalMode === 'create') {
        await apiFetch('/users', {
          method: 'POST',
          body: JSON.stringify({
            username: form.username,
            password: form.password,
            fullName: form.fullName,
            email: form.email,
            phoneZalo: form.phoneZalo || null,
            systemRole: form.systemRole,
            officialTitle: form.officialTitle,
            areaSummary: form.areaSummary || null,
            memberTeamIds: form.memberTeamIds,
            permissionOverrides: form.permissionOverrides,
          }),
        });
        setNotice(`Đã tạo thành công tài khoản @${form.username} (${form.fullName}).`);
      } else if (modalMode === 'edit' && editingId) {
        await apiFetch(`/users/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: form.fullName,
            email: form.email,
            phoneZalo: form.phoneZalo || null,
            systemRole: form.systemRole,
            officialTitle: form.officialTitle,
            areaSummary: form.areaSummary || null,
            memberTeamIds: form.memberTeamIds,
            permissionOverrides: form.permissionOverrides,
          }),
        });
        setNotice(`Đã cập nhật thông tin và phân quyền cho @${form.username}.`);
      }
      setModalError(null);
      setModalMode(null);
      await load();
      await refreshUser();
    } catch (err: any) {
      setModalError(err?.message ?? 'Không thể lưu tài khoản người dùng.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (u: AdminUserRow) => {
    const verb = u.isActive ? 'KHÓA / VÔ HIỆU HÓA' : 'KÍCH HOẠT LẠI';
    if (!window.confirm(`Xác nhận ${verb} tài khoản @${u.username} (${u.fullName})?`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/users/${u.id}/toggle-active`, { method: 'POST' });
      setNotice(
        u.isActive
          ? `Đã khóa tài khoản @${u.username} (dữ liệu lịch sử vẫn được bảo toàn).`
          : `Đã kích hoạt lại tài khoản @${u.username}.`,
      );
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể thay đổi trạng thái tài khoản.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (u: AdminUserRow) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/users/${u.id}/unlock`, { method: 'POST' });
      setNotice(`Đã mở khóa đăng nhập cho @${u.username}.`);
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể mở khóa tài khoản.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setBusy(true);
    setResetError(null);
    try {
      await apiFetch(`/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      setNotice(`Đã đặt lại mật khẩu chuẩn TK-03 cho @${resetTarget.username}.`);
      setResetError(null);
      setResetTarget(null);
      setNewPassword('');
      await load();
    } catch (err: any) {
      setResetError(err?.message ?? 'Không thể đặt lại mật khẩu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <IconUserCog size={22} /> Quản trị Người dùng &amp; Phân quyền chi tiết
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Thêm / khóa tài khoản (bảo toàn lịch sử) · Điều chỉnh vai trò &amp; cấp/thu hồi từng quyền cụ thể có hiệu lực tức thì · Ghi nhật ký bất biến
          </p>
        </div>
        {data && (
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer"
          >
            <IconPlus size={16} /> Thêm người dùng mới
          </button>
        )}
      </div>

      {/* KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="surface-card rounded-xl p-4">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Tổng tài khoản</div>
            <div className="text-2xl font-bold mt-0.5">{data.summary.total}</div>
          </div>
          <div className="surface-card rounded-xl p-4 border-l-4 border-l-emerald-500">
            <div className="text-xs font-semibold text-emerald-500">Đang hoạt động</div>
            <div className="text-2xl font-bold mt-0.5">{data.summary.active}</div>
          </div>
          <div className="surface-card rounded-xl p-4 border-l-4 border-l-slate-500">
            <div className="text-xs font-semibold opacity-75">Đã khóa / Ngừng hoạt động</div>
            <div className="text-2xl font-bold mt-0.5">{data.summary.disabled}</div>
          </div>
          <div className="surface-card rounded-xl p-4 border-l-4 border-l-violet-500">
            <div className="text-xs font-semibold text-violet-500">Có phân quyền tùy chỉnh</div>
            <div className="text-2xl font-bold mt-0.5">{data.summary.withCustomPermissions}</div>
          </div>
        </div>
      )}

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

      {/* Filter Bar */}
      {data && (
        <div className="surface-card rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <IconSearch
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 opacity-60"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo họ tên, tên đăng nhập, email, địa bàn..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="sm:w-52 px-3 py-2 rounded-xl border text-sm"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <option value="">Tất cả vai trò</option>
            {Object.entries(ROLE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v} ({k})
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs sm:text-sm font-medium cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={showDisabled}
              onChange={(e) => setShowDisabled(e.target.checked)}
            />
            Hiện tài khoản đã khóa
          </label>
        </div>
      )}

      {/* Desktop Table */}
      {data && (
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
                  <th className="py-3 px-3 w-[23%]">Cán bộ / Tài khoản</th>
                  <th className="py-3 px-3 whitespace-nowrap w-[15%]">Vai trò &amp; Chức danh</th>
                  <th className="py-3 px-3 w-[22%]">Địa bàn / Tổ phụ trách</th>
                  <th className="py-3 px-3 whitespace-nowrap w-[14%]">Phân quyền riêng</th>
                  <th className="py-3 px-3 whitespace-nowrap w-[10%]">Trạng thái</th>
                  <th className="py-3 px-3 whitespace-nowrap w-[16%]">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((u) => (
                  <tr
                    key={u.id}
                    className="border-b align-top"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      opacity: u.isActive ? 1 : 0.62,
                    }}
                  >
                    <td className="py-3 px-3">
                      <div className="font-semibold">{u.fullName}</div>
                      <div className="text-xs font-mono opacity-75">
                        @{u.username} · {u.email}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border" style={{ borderColor: 'var(--border-subtle)' }}>
                        {ROLE_LABELS[u.systemRole]} ({u.systemRole})
                      </span>
                      <div className="text-xs opacity-70 mt-1">{u.officialTitle}</div>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <div>{u.areaSummary ?? '—'}</div>
                      {u.ledTeamNames.length > 0 && (
                        <div className="text-blue-500 font-medium mt-0.5">
                          Tổ trưởng: {u.ledTeamNames.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {u.customOverrideCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => openEdit(u, 'permissions')}
                          className="text-xs font-semibold px-2.5 py-1 rounded-full bg-violet-500/15 text-violet-500 cursor-pointer"
                        >
                          {u.customOverrideCount} quyền tùy chỉnh
                        </button>
                      ) : (
                        <span className="text-xs opacity-65">Mặc định vai trò</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {!u.isActive ? (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-400">
                          Đã khóa
                        </span>
                      ) : u.isLockedOut ? (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-500/15 text-red-500">
                          Tạm khóa 15p
                        </span>
                      ) : (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                          Hoạt động
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(u, 'profile')}
                          title="Chỉnh sửa thông tin"
                          className="p-1.5 rounded-lg border cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <IconEdit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(u, 'permissions')}
                          title="Điều chỉnh phân quyền chi tiết"
                          className="px-2 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <IconShield size={13} /> Phân quyền
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword('');
                            setError(null);
                          }}
                          title="Đặt lại mật khẩu"
                          className="p-1.5 rounded-lg border cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <IconKey size={14} />
                        </button>
                        {u.isLockedOut && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUnlock(u)}
                            className="px-2 py-1 rounded-lg bg-amber-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mở khóa
                          </button>
                        )}
                        {u.id !== currentUser?.id && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleActive(u)}
                            className={`px-2 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                              u.isActive
                                ? 'border-red-500/40 text-red-500 hover:bg-red-500/10'
                                : 'border-emerald-500/40 text-emerald-500 hover:bg-emerald-500/10'
                            }`}
                          >
                            {u.isActive ? 'Khóa' : 'Mở lại'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mobile & Tablet Cards */}
      {data && (
        <div className="lg:hidden space-y-3">
          {filteredItems.map((u) => (
            <div
              key={u.id}
              className="surface-card rounded-2xl p-4 space-y-2.5"
              style={{ opacity: u.isActive ? 1 : 0.65 }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm">{u.fullName}</div>
                  <div className="text-xs font-mono opacity-75">@{u.username}</div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full border" style={{ borderColor: 'var(--border-subtle)' }}>
                  {ROLE_LABELS[u.systemRole]}
                </span>
              </div>
              <div className="text-xs space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
                <div>{u.email}</div>
                {u.areaSummary && <div>Địa bàn: {u.areaSummary}</div>}
                <div>
                  Quyền riêng:{' '}
                  <strong>
                    {u.customOverrideCount > 0
                      ? `${u.customOverrideCount} quyền tùy chỉnh`
                      : 'Mặc định theo vai trò'}
                  </strong>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openEdit(u, 'profile')}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Sửa thông tin
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(u, 'permissions')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold btn-accent cursor-pointer"
                >
                  Phân quyền
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(u);
                    setNewPassword('');
                  }}
                  className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Đổi MK
                </button>
                {u.id !== currentUser?.id && (
                  <button
                    type="button"
                    onClick={() => handleToggleActive(u)}
                    className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold cursor-pointer"
                  >
                    {u.isActive ? 'Khóa tài khoản' : 'Kích hoạt lại'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit & Granular Permission Modal */}
      {modalMode && data && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="surface-card w-full sm:max-w-3xl rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-bold">
                  {modalMode === 'create'
                    ? 'Thêm người dùng mới & Phân quyền'
                    : `Điều chỉnh tài khoản & Phân quyền: @${form.username}`}
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Thay đổi phân quyền có hiệu lực ngay lập tức trên máy chủ và được ghi vết vào Nhật ký hệ thống.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setModalMode(null);
                }}
                className="p-1.5 rounded-lg cursor-pointer"
              >
                <IconX size={18} />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setModalTab('profile')}
                className="px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    modalTab === 'profile' ? 'var(--accent)' : 'var(--bg-subtle)',
                  color:
                    modalTab === 'profile' ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                1. Thông tin &amp; Vai trò
              </button>
              <button
                type="button"
                onClick={() => setModalTab('permissions')}
                className="px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    modalTab === 'permissions' ? 'var(--accent)' : 'var(--bg-subtle)',
                  color:
                    modalTab === 'permissions' ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                2. Phân quyền chi tiết ({Object.keys(form.permissionOverrides).length} tùy chỉnh)
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start justify-between gap-2"
              >
                <span className="font-medium break-words">{modalError}</span>
                <button
                  type="button"
                  onClick={() => setModalError(null)}
                  className="p-0.5 cursor-pointer shrink-0"
                >
                  <IconX size={15} />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveUser} className="space-y-4">
              {modalTab === 'profile' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Tên đăng nhập *
                    </label>
                    <input
                      required
                      disabled={modalMode === 'edit'}
                      value={form.username}
                      onChange={(e) =>
                        setForm({ ...form, username: e.target.value.toLowerCase() })
                      }
                      placeholder="vd: nvan_a"
                      className="w-full px-3 py-2 rounded-xl border text-sm disabled:opacity-65"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Họ và tên *
                    </label>
                    <input
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Nguyễn Văn A"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Email công vụ *</label>
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="nvana@sct.thanhhoa.gov.vn"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Số điện thoại Zalo</label>
                    <input
                      value={form.phoneZalo}
                      onChange={(e) => setForm({ ...form, phoneZalo: e.target.value })}
                      placeholder="0912..."
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  {modalMode === 'create' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">
                        Mật khẩu khởi tạo (chuẩn TK-03: ≥ 8 ký tự, chữ hoa, thường, số &amp; ký tự đặc biệt) *
                      </label>
                      <input
                        required
                        type="password"
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        placeholder="Ví dụ: Dcks@2026"
                        className="w-full px-3 py-2 rounded-xl border text-sm"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Vai trò hệ thống *
                    </label>
                    <select
                      value={form.systemRole}
                      onChange={(e) => {
                        const nextRole = e.target.value as SystemRole;
                        setForm({
                          ...form,
                          systemRole: nextRole,
                          officialTitle: DEFAULT_TITLE_FOR_ROLE[nextRole],
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <option value="TP">Trưởng phòng (TP)</option>
                      <option value="PP">Phó trưởng phòng (PP)</option>
                      <option value="CV">Chuyên viên (CV)</option>
                      <option value="LDS">Lãnh đạo Sở – Chỉ xem &amp; chỉ đạo (LDS)</option>
                      <option value="ADMIN">Quản trị hệ thống (ADMIN)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Chức danh hành chính hiển thị báo cáo *
                    </label>
                    <select
                      value={form.officialTitle}
                      onChange={(e) =>
                        setForm({ ...form, officialTitle: e.target.value as OfficialTitle })
                      }
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <option value="Trưởng phòng">Trưởng phòng</option>
                      <option value="Phó trưởng phòng">Phó trưởng phòng</option>
                      <option value="Chuyên viên">Chuyên viên</option>
                      <option value="Lãnh đạo Sở">Lãnh đạo Sở</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">
                      Địa bàn phụ trách / Mô tả công tác
                    </label>
                    <input
                      value={form.areaSummary}
                      onChange={(e) => setForm({ ...form, areaSummary: e.target.value })}
                      placeholder="VD: Cẩm Thủy, Thiệu Hóa, Quảng Xương..."
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1.5">
                      Thành viên các Tổ công tác
                    </label>
                    <div
                      className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-2.5 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {data.teams.map((t) => {
                        const checked = form.memberTeamIds.includes(t.id);
                        return (
                          <label key={t.id} className="flex items-center gap-2 text-xs cursor-pointer py-0.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setForm((prev) => ({
                                    ...prev,
                                    memberTeamIds: [...prev.memberTeamIds, t.id],
                                  }));
                                } else {
                                  setForm((prev) => ({
                                    ...prev,
                                    memberTeamIds: prev.memberTeamIds.filter((id) => id !== t.id),
                                  }));
                                }
                              }}
                            />
                            <span className="truncate">{t.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {modalTab === 'permissions' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border text-xs" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}>
                    <span>
                      Vai trò gốc: <strong>{ROLE_LABELS[form.systemRole]}</strong>. Chọn <strong>Mặc định</strong> để tuân theo Quy chế, hoặc <strong>Cấp quyền / Chặn quyền</strong> để tùy chỉnh riêng cho người dùng này.
                    </span>
                    {Object.keys(form.permissionOverrides).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, permissionOverrides: {} }))}
                        className="underline font-semibold cursor-pointer text-blue-500"
                      >
                        Khôi phục mặc định vai trò
                      </button>
                    )}
                  </div>

                  <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-1">
                    {groupedActions.map(([groupName, actions]) => (
                      <div key={groupName} className="space-y-2">
                        <div className="text-xs font-bold uppercase tracking-wide opacity-75">
                          {groupName}
                        </div>
                        <div className="space-y-1.5">
                          {actions.map((act) => {
                            const defaultAllowed = getRoleDefaultAllowed(act.code);
                            const override = form.permissionOverrides[act.code];
                            const state: 'default' | 'allow' | 'deny' =
                              override === true
                                ? 'allow'
                                : override === false
                                  ? 'deny'
                                  : 'default';

                            return (
                              <div
                                key={act.code}
                                className="p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                style={{
                                  backgroundColor: 'var(--bg-subtle)',
                                  borderColor:
                                    state === 'allow'
                                      ? '#10B981'
                                      : state === 'deny'
                                        ? '#EF4444'
                                        : 'var(--border-subtle)',
                                }}
                              >
                                <div className="text-xs sm:text-sm">
                                  <div className="font-medium flex flex-wrap items-center gap-1.5">
                                    <span>{act.label}</span>
                                    {act.sensitive && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold">
                                        Quyền nhạy cảm
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] opacity-65">
                                    {act.regulationRef} · Mặc định vai trò:{' '}
                                    <strong className={defaultAllowed ? 'text-emerald-500' : 'text-slate-400'}>
                                      {defaultAllowed ? 'Cho phép' : 'Không'}
                                    </strong>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {(
                                    [
                                      { key: 'default', label: 'Mặc định' },
                                      { key: 'allow', label: 'Cấp quyền' },
                                      { key: 'deny', label: 'Chặn' },
                                    ] as const
                                  ).map((btn) => {
                                    const active = state === btn.key;
                                    const activeStyle =
                                      btn.key === 'allow'
                                        ? { backgroundColor: '#10B981', color: '#FFFFFF' }
                                        : btn.key === 'deny'
                                          ? { backgroundColor: '#EF4444', color: '#FFFFFF' }
                                          : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' };
                                    return (
                                      <button
                                        key={btn.key}
                                        type="button"
                                        onClick={() => setOverrideState(act.code, btn.key)}
                                        className="px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer"
                                        style={{
                                          borderColor: 'var(--border-subtle)',
                                          ...(active ? activeStyle : { opacity: 0.7 }),
                                        }}
                                      >
                                        {btn.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {modalError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm font-medium break-words"
                >
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setModalMode(null);
                  }}
                  className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <IconCheck size={16} />
                  {busy
                    ? 'Đang lưu...'
                    : modalMode === 'create'
                      ? 'Tạo tài khoản & Áp quyền'
                      : 'Lưu thay đổi & Áp quyền ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="surface-card w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-1.5">
                <IconLock size={17} /> Đặt lại mật khẩu: @{resetTarget.username}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setResetError(null);
                  setResetTarget(null);
                }}
                className="p-1 cursor-pointer"
              >
                <IconX size={18} />
              </button>
            </div>
            {resetError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start justify-between gap-2"
              >
                <span className="font-medium break-words">{resetError}</span>
                <button
                  type="button"
                  onClick={() => setResetError(null)}
                  className="p-0.5 cursor-pointer shrink-0"
                >
                  <IconX size={15} />
                </button>
              </div>
            )}
            <form onSubmit={handleResetPassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Mật khẩu mới (chuẩn TK-03: ≥ 8 ký tự, hoa, thường, số, ký tự đặc biệt) *
                </label>
                <input
                  required
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới..."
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
                  onClick={() => {
                    setResetError(null);
                    setResetTarget(null);
                  }}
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
                  Cập nhật mật khẩu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
