'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { canDo } from '@qlcv/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from './AuthProvider';
import { useTheme } from './ThemeProvider';
import { AccountProfileModal, UserAvatar } from './AccountProfileModal';
import { LoadingState } from './LoadingState';
import {
  IconBarChart,
  IconBell,
  IconBookOpen,
  IconCalendar,
  IconClockZap,
  IconDashboard,
  IconKey,
  IconLayers,
  IconList,
  IconLogout,
  IconMapPin,
  IconMenu,
  IconMoon,
  IconShield,
  IconSidebarToggle,
  IconSun,
  IconUpload,
  IconUserCheck,
  IconUserCog,
  IconUsers,
  IconX,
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

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  group: 'core' | 'specialty' | 'admin';
  badge?: number;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, refreshUser } = useAuth();
  const { theme, setTheme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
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

  // Close mobile drawer automatically on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Close mobile drawer on Escape key & lock background scroll when open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  const lastNotifFetchRef = React.useRef<number>(0);

  useEffect(() => {
    if (!user) return;
    const now = Date.now();
    if (pathname !== '/notifications' && now - lastNotifFetchRef.current < 20_000) {
      return;
    }
    lastNotifFetchRef.current = now;
    apiFetch<{ unreadCount: number }>('/notifications?limit=1')
      .then((res) => setUnreadCount(res.unreadCount))
      .catch(() => {});
  }, [user, pathname]);

  if (loading || !user) {
    return <LoadingState fullScreen />;
  }

  const roleLabel = ROLE_LABELS[user.effectiveRole] ?? user.officialTitle;
  const canAudit = canDo(user, 'admin_system').allowed;
  const canImportEoffice = canDo(user, 'import_eoffice').allowed;
  const canSeeDelegations =
    user.systemRole === 'TP' ||
    user.systemRole === 'PP' ||
    user.systemRole === 'LDS' ||
    user.systemRole === 'ADMIN';

  const navItems: NavItem[] = [
    { href: '/', label: 'Bảng điều hành', mobileLabel: 'Tổng quan', icon: IconDashboard, group: 'core' },
    { href: '/tasks', label: 'Danh sách nhiệm vụ', mobileLabel: 'Nhiệm vụ', icon: IconList, group: 'core' },
    ...(user.systemRole !== 'LDS'
      ? [
          { href: '/my-tasks', label: 'Việc của tôi', mobileLabel: 'Việc tôi', icon: IconUserCheck, group: 'core' as const },
          { href: '/quick-update', label: 'Cập nhật nhanh 16h30', mobileLabel: 'Cập nhật', icon: IconClockZap, group: 'core' as const },
        ]
      : []),
    { href: '/tthc', label: 'Hồ sơ TTHC', mobileLabel: 'Hồ sơ TTHC', icon: IconLayers, group: 'specialty' },
    { href: '/teams', label: 'Tổ công tác', mobileLabel: 'Tổ công tác', icon: IconUsers, group: 'specialty' },
    ...(canImportEoffice
      ? [{ href: '/eoffice-import', label: 'Nhập từ eOffice', mobileLabel: 'eOffice', icon: IconUpload, group: 'specialty' as const }]
      : []),
    { href: '/schedules', label: 'Lịch công tác tuần', mobileLabel: 'Lịch tuần', icon: IconCalendar, group: 'specialty' },
    { href: '/mines', label: 'CSDL Mỏ khoáng sản', mobileLabel: 'CSDL Mỏ', icon: IconMapPin, group: 'specialty' },
    { href: '/reports', label: 'Báo cáo & Đánh giá', mobileLabel: 'Báo cáo', icon: IconBarChart, group: 'specialty' },
    ...(canSeeDelegations
      ? [{ href: '/delegations', label: 'Ủy quyền điều hành', mobileLabel: 'Ủy quyền', icon: IconKey, group: 'admin' as const }]
      : []),
    {
      href: '/notifications',
      label: 'Thông báo & Nhắc việc',
      mobileLabel: 'Thông báo',
      icon: IconBell,
      group: 'admin',
      badge: unreadCount,
    },
    ...(canAudit
      ? [
          { href: '/admin/users', label: 'Quản trị người dùng', mobileLabel: 'Người dùng', icon: IconUserCog, group: 'admin' as const },
          { href: '/audit', label: 'Nhật ký hệ thống', mobileLabel: 'Nhật ký', icon: IconShield, group: 'admin' as const },
        ]
      : []),
    {
      href: '/guide',
      label: 'Hướng dẫn sử dụng',
      mobileLabel: 'Hướng dẫn',
      icon: IconBookOpen,
      group: 'admin',
    },
  ];

  const isRouteActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  // 4 core quick-access tabs for mobile bottom bar + 5th "Menu" button opening the full drawer
  const primaryMobileHrefs =
    user.systemRole === 'LDS'
      ? ['/', '/tasks', '/tthc', '/mines']
      : ['/', '/tasks', '/quick-update', '/mines'];

  const bottomQuickTabs = primaryMobileHrefs
    .map((h) => navItems.find((i) => i.href === h))
    .filter((x): x is NavItem => Boolean(x));

  const isCurrentRouteInMoreMenu = !bottomQuickTabs.some((t) => isRouteActive(t.href));

  const drawerGroups: Array<{ key: NavItem['group']; title: string }> = [
    { key: 'core', title: 'Điều hành & Nhiệm vụ' },
    { key: 'specialty', title: 'Chuyên môn & CSDL' },
    { key: 'admin', title: 'Quản trị & Tiện ích' },
  ];

  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row">
      {/* Desktop & Tablet Collapsible Icon-Rail Sidebar */}
      <aside
        className={`hidden md:flex print:hidden flex-col shrink-0 border-r transition-all duration-200 sticky top-0 h-screen ${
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
            <img
              src="/logo.png"
              alt="Logo QLCV Phòng Địa chất và Khoáng sản"
              title="QLCV Phòng Địa chất và Khoáng sản"
              className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-sm"
            />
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
            const active = isRouteActive(item.href);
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

          {/* Authenticated User Footer — Click avatar/name to open Account Profile (Avatar + Password) */}
          <div
            className={`flex items-center gap-2 ${
              collapsed ? 'flex-col justify-center' : 'justify-between'
            }`}
          >
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              title="Tài khoản cá nhân (Đổi ảnh đại diện & mật khẩu)"
              className={`flex items-center gap-2.5 min-w-0 text-left rounded-xl p-1 -m-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors ${
                collapsed ? 'justify-center' : 'flex-1'
              }`}
            >
              <UserAvatar user={user} size="sm" />
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate" title={user.fullName}>
                    {user.fullName}
                  </div>
                  <div
                    className="text-xs truncate"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {roleLabel}
                  </div>
                </div>
              )}
            </button>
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

      {/* Mobile Full Slide-Over Navigation Drawer (< 768px) — opened via single bottom Menu button */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng hệ thống"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Drawer Panel */}
          <aside
            className="relative z-10 w-[84vw] max-w-[320px] h-full flex flex-col border-r shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {/* Drawer Header */}
            <div
              className="px-4 py-3.5 border-b flex items-center justify-between gap-2 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/logo.png"
                  alt="Logo QLCV Phòng Địa chất và Khoáng sản"
                  className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-sm"
                />
                <div className="min-w-0">
                  <div className="font-bold text-sm leading-tight">QLCV Phòng ĐCKS</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Sở Công Thương Thanh Hóa
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
                className="p-2 rounded-xl border cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <IconX size={18} />
              </button>
            </div>

            {/* User Profile Card inside Drawer — Tap to change avatar / password */}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setProfileModalOpen(true);
              }}
              className="mx-3 mt-3 p-3 rounded-xl border shrink-0 flex items-center gap-3 text-left cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <UserAvatar user={user} size="md" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold leading-snug truncate">{user.fullName}</div>
                <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--accent)' }}>
                  {roleLabel}
                </div>
                <div className="text-[11px] mt-1 font-medium underline" style={{ color: 'var(--text-muted)' }}>
                  Đổi ảnh đại diện &amp; mật khẩu →
                </div>
              </div>
            </button>

            {/* Full Navigation Links grouped cleanly (zero text truncation) */}
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
              {drawerGroups.map((grp) => {
                const groupItems = navItems.filter((i) => i.group === grp.key);
                if (groupItems.length === 0) return null;
                return (
                  <div key={grp.key} className="space-y-1">
                    <div
                      className="px-2.5 text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {grp.title}
                    </div>
                    {groupItems.map((item) => {
                      const active = isRouteActive(item.href);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                            color: active ? 'var(--accent)' : 'var(--text-primary)',
                          }}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon size={20} className="shrink-0" />
                            <span className="leading-snug">{item.label}</span>
                          </span>
                          {item.badge !== undefined && item.badge > 0 && (
                            <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                              {item.badge > 99 ? '99+' : item.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
            </nav>

            {/* Drawer Footer: Theme Switcher + Logout */}
            <div
              className="p-3 border-t space-y-2.5 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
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
                  className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      theme === 'light' ? 'var(--bg-surface)' : 'transparent',
                    color:
                      theme === 'light'
                        ? 'var(--text-primary)'
                        : 'var(--text-muted)',
                  }}
                >
                  <IconSun size={15} /> Bản Sáng
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      theme === 'dark' ? 'var(--bg-surface)' : 'transparent',
                    color:
                      theme === 'dark' ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <IconMoon size={15} /> Bản Tối
                </button>
              </div>

              <button
                type="button"
                onClick={logout}
                className="w-full py-2.5 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 text-rose-600 dark:text-rose-400 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <IconLogout size={16} /> Đăng xuất tài khoản
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area — 100% fluid width on PC, safe bottom spacing on mobile */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 md:pb-0">
        {/* Delegation Banner (PRD Điều 5.7) */}
        {user.effectiveRole === 'PP_DEL' && user.activeDelegation && (
          <div className="bg-violet-600 text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-between gap-2">
            <span>
              Đang điều hành thay Trưởng phòng (Điều 5.7) — Lý do:{' '}
              {user.activeDelegation.reason}
            </span>
          </div>
        )}

        {/* Topbar — Single clean logo on mobile (no duplicate top hamburger menu!) */}
        <header
          className="h-14 sm:h-16 px-3 sm:px-6 border-b flex items-center justify-between gap-2.5 sticky top-0 z-20 print:hidden"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="Logo QLCV Phòng ĐCKS"
              className="md:hidden w-8 h-8 rounded-lg object-cover shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold truncate">
                Phòng Địa chất và Khoáng sản
              </div>
              <div
                className="text-xs truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                {user.fullName} · {roleLabel}
                <span className="hidden sm:inline">
                  {user.areaSummary ? ` · ${user.areaSummary}` : ''}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
              onClick={() => setProfileModalOpen(true)}
              title="Tài khoản cá nhân (Đổi ảnh đại diện & mật khẩu)"
              className="rounded-full p-0.5 border cursor-pointer hover:opacity-90 transition-opacity"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <UserAvatar user={user} size="sm" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Nav (< 768px) — 4 crystal-clear primary tabs + single Menu button */}
      <nav
        aria-label="Điều hướng nhanh trên di động"
        className="md:hidden print:hidden fixed bottom-0 left-0 right-0 z-30 border-t grid grid-cols-5 px-1 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {bottomQuickTabs.map((item) => {
          const active = isRouteActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center justify-center gap-1 py-1 px-0.5 rounded-xl transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Icon size={20} className="shrink-0" />
              <span className="text-[11px] leading-tight font-semibold text-center whitespace-nowrap">
                {item.mobileLabel}
              </span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-expanded={mobileMenuOpen}
          className="flex flex-col items-center justify-center gap-1 py-1 px-0.5 rounded-xl cursor-pointer transition-colors"
          style={{
            backgroundColor:
              mobileMenuOpen || isCurrentRouteInMoreMenu
                ? 'var(--accent-soft)'
                : 'transparent',
            color:
              mobileMenuOpen || isCurrentRouteInMoreMenu
                ? 'var(--accent)'
                : 'var(--text-secondary)',
          }}
        >
          <IconMenu size={20} className="shrink-0" />
          <span className="text-[11px] leading-tight font-semibold text-center whitespace-nowrap">
            Menu
          </span>
        </button>
      </nav>

      {/* Self-service Account Profile Modal (Avatar & Change Password) */}
      {profileModalOpen && (
        <AccountProfileModal
          user={user}
          roleLabel={roleLabel}
          onClose={() => setProfileModalOpen(false)}
          onUpdated={refreshUser}
        />
      )}
    </div>
  );
}
