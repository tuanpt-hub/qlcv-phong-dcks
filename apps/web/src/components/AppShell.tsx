'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { canDo } from '@qlcv/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from './AuthProvider';
import { useTheme } from './ThemeProvider';
import {
  IconBarChart,
  IconBell,
  IconCalendar,
  IconClockZap,
  IconDashboard,
  IconKey,
  IconLayers,
  IconList,
  IconLogout,
  IconMapPin,
  IconMoon,
  IconShield,
  IconSidebarToggle,
  IconSun,
  IconUpload,
  IconUserCheck,
  IconUserCog,
  IconUsers,
} from './Icons';

const ROLE_LABELS: Record<string, string> = {
  TP: 'Trưởng phòng',
  PP_DEL: 'Phó TP (Ủy quyền TP)',
  PP: 'Phó trưởng phòng',
  TT: 'Chuyên viên · Tổ trưởng',
  CV: 'Chuyên viên',
  LDS: 'Lãnh đạo Sở (Chỉ xem)',
  ADMIN: 'Quản trị hệ thống',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const { theme, setTheme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // PRD Section 5: Tablet (768-1199px) defaults to Icon-Rail to maximize horizontal data space
  useEffect(() => {
    const checkViewport = () => {
      if (window.innerWidth >= 768 && window.innerWidth < 1200) {
        setCollapsed(true);
      }
    };
    checkViewport();
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ unreadCount: number }>('/notifications?limit=1')
      .then((res) => setUnreadCount(res.unreadCount))
      .catch(() => {});
  }, [user, pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm">
        Đang tải không gian làm việc...
      </div>
    );
  }

  const canAudit = canDo(user, 'admin_system').allowed;
  const canImportEoffice = canDo(user, 'import_eoffice').allowed;
  const canSeeDelegations =
    user.systemRole === 'TP' ||
    user.systemRole === 'PP' ||
    user.systemRole === 'LDS' ||
    user.systemRole === 'ADMIN';

  const navItems = [
    { href: '/', label: 'Bảng điều hành', icon: IconDashboard },
    { href: '/tasks', label: 'Danh sách nhiệm vụ', icon: IconList },
    ...(user.systemRole !== 'LDS'
      ? [
          { href: '/my-tasks', label: 'Việc của tôi', icon: IconUserCheck },
          { href: '/quick-update', label: 'Cập nhật nhanh 16h30', icon: IconClockZap },
        ]
      : []),
    { href: '/tthc', label: 'Hồ sơ TTHC', icon: IconLayers },
    { href: '/teams', label: 'Tổ công tác', icon: IconUsers },
    ...(canImportEoffice
      ? [{ href: '/eoffice-import', label: 'Nhập từ eOffice', icon: IconUpload }]
      : []),
    { href: '/schedules', label: 'Lịch công tác tuần', icon: IconCalendar },
    { href: '/mines', label: 'CSDL Mỏ khoáng sản', icon: IconMapPin },
    { href: '/reports', label: 'Báo cáo & Đánh giá', icon: IconBarChart },
    ...(canSeeDelegations
      ? [{ href: '/delegations', label: 'Ủy quyền điều hành', icon: IconKey }]
      : []),
    { href: '/notifications', label: 'Thông báo & Nhắc việc', icon: IconBell },
    ...(canAudit
      ? [
          { href: '/admin/users', label: 'Quản trị người dùng', icon: IconUserCog },
          { href: '/audit', label: 'Nhật ký hệ thống', icon: IconShield },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row">
      {/* Desktop & Tablet Collapsible Icon-Rail Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[70px]' : 'w-[252px]'
        }`}
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div
          className="h-16 px-3 flex items-center justify-between border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center font-bold text-xs"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
              title="QLCV Phòng Địa chất và Khoáng sản"
            >
              ĐC
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">QLCV Phòng ĐCKS</div>
                <div
                  className="text-xs truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Sở Công Thương TH
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Mở rộng menu dọc' : 'Thu gọn thành thanh biểu tượng'}
            className="p-1.5 rounded-lg cursor-pointer hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}
          >
            <IconSidebarToggle size={18} />
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  collapsed ? 'justify-center px-0' : ''
                }`}
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={19} className="shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Light / Dark switcher in Sidebar (PRD Section 5) */}
        <div
          className="p-3 border-t space-y-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Bản Sáng' : 'Bản Tối'}
              className="w-full py-2 rounded-xl border flex items-center justify-center cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {theme === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
            </button>
          ) : (
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    theme === 'light' ? 'var(--bg-surface)' : 'transparent',
                  color:
                    theme === 'light'
                      ? 'var(--text-primary)'
                      : 'var(--text-muted)',
                }}
              >
                <IconSun size={14} /> Bản Sáng
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    theme === 'dark' ? 'var(--bg-surface)' : 'transparent',
                  color:
                    theme === 'dark' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <IconMoon size={14} /> Bản Tối
              </button>
            </div>
          )}

          {/* Authenticated User Footer */}
          <div
            className={`flex items-center gap-2.5 ${
              collapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate" title={user.fullName}>
                  {user.fullName}
                </div>
                <div
                  className="text-xs truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {ROLE_LABELS[user.effectiveRole] ?? user.officialTitle}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              title="Đăng xuất"
              className="p-2 rounded-lg border cursor-pointer shrink-0"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <IconLogout size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area — 100% fluid width on PC */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 md:pb-0">
        {/* Delegation Banner (PRD Điều 5.7) */}
        {user.effectiveRole === 'PP_DEL' && user.activeDelegation && (
          <div className="bg-violet-600 text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-between gap-2">
            <span>
              Đang điều hành thay Trưởng phòng (Điều 5.7) — Lý do:{' '}
              {user.activeDelegation.reason}
            </span>
          </div>
        )}

        {/* Topbar */}
        <header
          className="h-14 sm:h-16 px-4 sm:px-6 border-b flex items-center justify-between gap-3 sticky top-0 z-20"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              ĐC
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold truncate">
                Phòng Địa chất và Khoáng sản
              </div>
              <div
                className="text-xs hidden sm:block truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                {user.fullName} · {ROLE_LABELS[user.effectiveRole] ?? user.officialTitle}
                {user.areaSummary ? ` · ${user.areaSummary}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/notifications"
              title="Trung tâm thông báo & nhắc việc"
              className="relative p-2 rounded-xl border transition-colors"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <IconBell size={18} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Chuyển sang Bản Sáng' : 'Chuyển sang Bản Tối'}
              className="p-2 rounded-xl border cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {theme === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
            </button>
            <button
              type="button"
              onClick={logout}
              className="md:hidden p-2 rounded-xl border cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              title="Đăng xuất"
            >
              <IconLogout size={18} />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Nav (< 768px) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t flex items-center justify-around px-1 py-1.5"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {navItems.slice(0, 5).map((item) => {
          const active =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[12px] font-medium"
              style={{
                color: active ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <Icon size={18} />
              <span className="truncate max-w-[74px]">
                {item.label.split(' ')[0]}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
