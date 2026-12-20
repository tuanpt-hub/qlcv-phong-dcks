'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useTheme } from '@/components/ThemeProvider';
import { apiFetch } from '@/lib/api';
import { IconMoon, IconShield, IconSun } from '@/components/Icons';

interface DemoAccount {
  username: string;
  fullName: string;
  officialTitle: string;
  systemRole: string;
  areaSummary: string | null;
  ledTeams: Array<{ name: string }>;
}

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [username, setUsername] = useState('nvthanh');
  const [password, setPassword] = useState('Dcks@2026');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    apiFetch<DemoAccount[]>('/auth/demo-accounts')
      .then(setDemoAccounts)
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err: any) {
      setError(err?.message ?? 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const hasDemo = demoAccounts.length > 0;

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-8">
      <div
        className={`w-full ${
          hasDemo
            ? 'max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch'
            : 'max-w-md'
        }`}
      >
        {/* Login Card */}
        <div
          className={`${
            hasDemo ? 'lg:col-span-6' : 'w-full'
          } surface-card rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col justify-between`}
        >
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  ĐC
                </div>
                <div>
                  <h1 className="text-base font-bold leading-tight">
                    QLCV Phòng ĐCKS
                  </h1>
                  <p
                    className="text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Sở Công Thương tỉnh Thanh Hóa
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Chuyển sang Bản Sáng' : 'Chuyển sang Bản Tối'}
                className="p-2 rounded-lg border cursor-pointer transition-colors"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {theme === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
              </button>
            </div>

            <h2 className="text-xl font-bold mb-1">Đăng nhập hệ thống</h2>
            <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
              Phân quyền chặt theo Quy chế làm việc tháng 12/2026 (khóa 15 phút nếu sai 5 lần).
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-xl text-sm border border-red-400/40 bg-red-500/10 text-red-500">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Tên đăng nhập
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border outline-none text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  placeholder="Ví dụ: nvthanh"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Mật khẩu
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border outline-none text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl font-semibold text-sm btn-accent cursor-pointer transition-opacity disabled:opacity-60"
              >
                {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
              </button>
            </form>
          </div>

          <div
            className="mt-6 pt-4 border-t flex items-center gap-2 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            <IconShield size={15} />
            <span>JWT Session 30 phút · Server-Side RBAC · Nhật ký bất biến</span>
          </div>
        </div>

        {/* Quick-Test Accounts Panel (Shown only when SHOW_DEMO_ACCOUNTS=true / dev) */}
        {hasDemo && (
          <div className="lg:col-span-6 surface-card rounded-2xl p-6 shadow-sm flex flex-col">
            <h3 className="text-sm font-bold mb-1">
              Tài khoản kiểm thử theo Quy chế 12/2026 (Mật khẩu: Dcks@2026)
            </h3>
            <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
              Bấm vào 1 cán bộ để điền nhanh tài khoản và kiểm tra phạm vi dữ liệu từng vai trò.
            </p>
            <div className="space-y-1.5 overflow-y-auto max-h-[380px] pr-1">
              {demoAccounts.map((acc) => {
                const roleTag =
                  acc.systemRole === 'CV' && acc.ledTeams.length > 0
                    ? 'CV / Tổ trưởng'
                    : acc.officialTitle;
                const selected = username === acc.username;
                return (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword('Dcks@2026');
                      setError(null);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer"
                    style={{
                      backgroundColor: selected
                        ? 'var(--accent-soft)'
                        : 'var(--bg-subtle)',
                      borderColor: selected
                        ? 'var(--accent)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{acc.fullName}</span>
                      <span
                        className="text-xs px-2 py-0.5 rounded-md font-medium whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {roleTag}
                      </span>
                    </div>
                    <div
                      className="text-xs mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      @{acc.username} · {acc.areaSummary}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
