'use client';

import React, { useRef, useState } from 'react';
import {
  apiFetch,
  ApiUser,
  resolveAvatarUrl,
  setStoredToken,
} from '@/lib/api';
import { IconCheck, IconLock, IconTrash, IconUpload, IconX } from './Icons';

interface AccountProfileModalProps {
  user: ApiUser;
  roleLabel: string;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  user,
  size = 'md',
}: {
  user: { fullName: string; avatarUrl?: string | null };
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim =
    size === 'lg'
      ? 'w-20 h-20 text-xl'
      : size === 'sm'
        ? 'w-8 h-8 text-xs'
        : 'w-9 h-9 text-xs';

  const resolvedSrc = resolveAvatarUrl(user.avatarUrl);
  if (resolvedSrc) {
    return (
      <img
        src={resolvedSrc}
        alt={user.fullName}
        className={`${dim} rounded-full object-cover shrink-0 border`}
        style={{ borderColor: 'var(--border-subtle)' }}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-full shrink-0 flex items-center justify-center font-bold select-none`}
      style={{
        backgroundColor: 'var(--accent-soft)',
        color: 'var(--accent)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      {getInitials(user.fullName)}
    </div>
  );
}

/**
 * Resizes and center-crops an image File into a crisp 160x160 JPEG data URI (~8-15KB)
 * so uploads work instantaneously on Vercel Serverless without external blob storage.
 */
async function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AccountProfileModal({
  user,
  roleLabel,
  onClose,
  onUpdated,
}: AccountProfileModalProps) {
  const [tab, setTab] = useState<'profile' | 'password'>('profile');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user.avatarUrl ?? null);
  const [phoneZalo, setPhoneZalo] = useState(user.phoneZalo ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSelectAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError(null);
    setNotice(null);
    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn tệp hình ảnh (PNG, JPG, WEBP hoặc GIF).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Ảnh gốc quá lớn (tối đa 10MB).');
      return;
    }
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarPreview(compressed);
    } catch (err: any) {
      setError(err?.message ?? 'Không thể xử lý ảnh đại diện.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          avatarUrl: avatarPreview,
          phoneZalo: phoneZalo.trim() || null,
        }),
      });
      await onUpdated();
      setNotice('Đã lưu ảnh đại diện và thông tin cá nhân thành công.');
    } catch (err: any) {
      setError(err?.message ?? 'Không thể cập nhật hồ sơ cá nhân.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới và xác nhận mật khẩu không khớp nhau.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string; accessToken?: string }>(
        '/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        },
      );
      if (res.accessToken) {
        setStoredToken(res.accessToken);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(res.message || 'Đổi mật khẩu thành công.');
    } catch (err: any) {
      setError(err?.message ?? 'Không thể đổi mật khẩu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tài khoản cá nhân"
    >
      <div className="surface-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold">Tài khoản cá nhân</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              @{user.username} · {roleLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <IconX size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
              setTab('profile');
            }}
            className="py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === 'profile' ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'profile' ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            Ảnh đại diện &amp; Hồ sơ
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
              setTab('password');
            }}
            className="py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: tab === 'password' ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'password' ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            <IconLock size={14} /> Đổi mật khẩu
          </button>
        </div>

        {/* In-popup Alerts */}
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start justify-between gap-2"
          >
            <span className="font-medium break-words">{error}</span>
            <button type="button" onClick={() => setError(null)} className="p-0.5 cursor-pointer shrink-0">
              <IconX size={15} />
            </button>
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm flex items-start justify-between gap-2">
            <span className="font-medium break-words">{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="p-0.5 cursor-pointer shrink-0">
              <IconX size={15} />
            </button>
          </div>
        )}

        {/* TAB 1: Avatar & Profile */}
        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div
              className="p-4 rounded-xl border flex flex-col sm:flex-row items-center gap-4"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <UserAvatar user={{ fullName: user.fullName, avatarUrl: avatarPreview }} size="lg" />
              <div className="flex-1 text-center sm:text-left space-y-2">
                <div className="text-sm font-bold">{user.fullName}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {user.email}
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={handleSelectAvatar}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <IconUpload size={14} /> Chọn ảnh mới
                  </button>
                  {avatarPreview && (
                    <button
                      type="button"
                      onClick={() => setAvatarPreview(null)}
                      className="px-3 py-1.5 rounded-xl border text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1 cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <IconTrash size={14} /> Xóa ảnh
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Chức danh hành chính
                </label>
                <input
                  disabled
                  value={user.officialTitle}
                  className="w-full px-3 py-2 rounded-xl border text-sm opacity-75"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Số điện thoại / Zalo nhận nhắc việc
                </label>
                <input
                  type="text"
                  value={phoneZalo}
                  onChange={(e) => setPhoneZalo(e.target.value)}
                  placeholder="VD: 0912345678"
                  maxLength={20}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <IconCheck size={15} /> {busy ? 'Đang lưu...' : 'Lưu ảnh & hồ sơ'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: Self-Service Change Password */}
        {tab === 'password' && (
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Mật khẩu hiện tại *</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập mật khẩu đang sử dụng..."
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Mật khẩu mới * <span className="font-normal opacity-75">(≥ 8 ký tự, chữ hoa, thường, số &amp; ký tự đặc biệt)</span>
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="VD: Dcks@2027!"
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Xác nhận mật khẩu mới *</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới..."
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <IconLock size={15} /> {busy ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
