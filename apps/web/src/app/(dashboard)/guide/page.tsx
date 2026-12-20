'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';
import {
  buildRoleGuide,
  type GuideDiagramType,
  type GuideIconKey,
  type GuideScreenshot,
} from '@/lib/guide-data';
import {
  IconAlert,
  IconArrowRight,
  IconBarChart,
  IconBell,
  IconBookOpen,
  IconCalendar,
  IconCheck,
  IconClockZap,
  IconDashboard,
  IconKey,
  IconLayers,
  IconList,
  IconLock,
  IconMapPin,
  IconPrinter,
  IconSearch,
  IconShield,
  IconUpload,
  IconUserCheck,
  IconUserCog,
  IconUsers,
  IconX,
  IconZoomIn,
} from '@/components/Icons';

const SECTION_ICONS: Record<
  GuideIconKey,
  React.ComponentType<{ size?: number; className?: string }>
> = {
  dashboard: IconDashboard,
  tasks: IconList,
  myTasks: IconUserCheck,
  quickUpdate: IconClockZap,
  tthc: IconLayers,
  teams: IconUsers,
  eoffice: IconUpload,
  schedules: IconCalendar,
  mines: IconMapPin,
  reports: IconBarChart,
  delegations: IconKey,
  notifications: IconBell,
  adminUsers: IconUserCog,
  audit: IconShield,
  profile: IconUserCheck,
};

const SEVEN_STATUS_ITEMS = [
  {
    label: 'Trong hạn',
    dotClass: 'bg-emerald-500',
    pillClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
    desc: 'Đang thực hiện, còn trên 03 ngày trước hạn hoàn thành.',
  },
  {
    label: 'Sắp hạn',
    dotClass: 'bg-amber-500',
    pillClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
    desc: 'Còn từ 0 đến 03 ngày đến hạn – cần ưu tiên hoàn thiện.',
  },
  {
    label: 'Quá hạn',
    dotClass: 'bg-rose-500',
    pillClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
    desc: 'Đã vượt ngày hạn hoàn thành nhưng chưa báo cáo xong.',
  },
  {
    label: 'Tạm dừng',
    dotClass: 'bg-slate-500',
    pillClass:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700',
    desc: 'Tạm dừng có lý do chính đáng (chờ bổ sung hồ sơ/ý kiến).',
  },
  {
    label: 'Chờ TT duyệt',
    dotClass: 'bg-teal-500',
    pillClass:
      'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/60',
    desc: 'Chuyên viên đã nộp số VB eOffice, chờ Tổ trưởng duyệt Cấp 1.',
  },
  {
    label: 'Chờ TP duyệt',
    dotClass: 'bg-violet-500',
    pillClass:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800/60',
    desc: 'Đã qua Tổ trưởng (hoặc việc trực tiếp), chờ Trưởng phòng duyệt Cấp 2.',
  },
  {
    label: 'Hoàn thành',
    dotClass: 'bg-blue-500',
    pillClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60',
    desc: 'Trưởng phòng đã xác nhận hoàn thành và chấm điểm chất lượng 1–5 sao.',
  },
];

function GuideDiagram({ type }: { type: GuideDiagramType }) {
  if (type === 'status_7_colors') {
    return (
      <div
        className="rounded-xl p-4 border"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
            Sơ đồ 7 trạng thái nghiệp vụ (Thứ tự bộ lọc 1-click)
          </div>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Chuẩn Quy chế làm việc Phòng ĐCKS
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {SEVEN_STATUS_ITEMS.map((st, idx) => (
            <div
              key={st.label}
              className="rounded-lg p-2.5 border flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.pillClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                  {st.label}
                </span>
                <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                  #{idx + 1}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {st.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'quick_update_3_colors') {
    const cards = [
      {
        title: 'Màu Xanh lá · Đã cập nhật hôm nay',
        badge: 'Đạt yêu cầu ngày',
        border: 'border-l-4 border-l-emerald-500 border-emerald-200 dark:border-emerald-800/60',
        badgeClass:
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
        desc: 'Cán bộ đã cập nhật % tiến độ và ghi chú kết quả trong ngày làm việc hôm nay.',
      },
      {
        title: 'Màu Vàng · Chưa cập nhật hôm nay',
        badge: 'Cần cập nhật trước 16h30',
        border: 'border-l-4 border-l-amber-500 border-amber-200 dark:border-amber-800/60',
        badgeClass:
          'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
        desc: 'Đã cập nhật hôm qua nhưng hôm nay chưa ghi nhận tiến độ mới trước 16h30.',
      },
      {
        title: 'Màu Đỏ · Sang ngày sau chưa cập nhật',
        badge: 'Cảnh báo trễ cập nhật',
        border: 'border-l-4 border-l-rose-500 border-rose-200 dark:border-rose-800/60',
        badgeClass:
          'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
        desc: 'Đã qua ngày làm việc tiếp theo vẫn chưa cập nhật tiến độ – cần xử lý và báo ngay.',
      },
    ];

    return (
      <div
        className="rounded-xl p-4 border"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div
          className="text-xs font-semibold uppercase tracking-wide mb-3"
          style={{ color: 'var(--text-secondary)' }}
        >
          Quy ước 3 màu trạng thái Cập nhật nhanh 16h30 (Điều 12.1)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {cards.map((c) => (
            <div
              key={c.title}
              className={`rounded-xl p-3.5 border ${c.border}`}
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <span
                className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full mb-2 ${c.badgeClass}`}
              >
                {c.badge}
              </span>
              <div className="text-sm font-semibold mb-1">{c.title}</div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {c.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // approval_2_level
  const stages = [
    {
      step: 'Bước 1',
      actor: 'Người chủ trì',
      action: 'Báo cáo hoàn thành',
      detail: 'Nhập Số văn bản kết quả trên eOffice, ngày ban hành/trình LĐ Sở (không tải tệp).',
      tone: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60',
    },
    {
      step: 'Bước 2',
      actor: 'Tổ trưởng (Cấp 1)',
      action: 'Xác nhận / Trả lại',
      detail: 'Rà soát việc thuộc Tổ ở trạng thái "Chờ TT duyệt". (Việc trực tiếp TP giao sẽ đi thẳng Bước 3).',
      tone: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/60',
    },
    {
      step: 'Bước 3',
      actor: 'Trưởng phòng (Cấp 2)',
      action: 'Duyệt & Chấm 1–5 sao',
      detail: 'Kiểm tra kết quả ở trạng thái "Chờ TP duyệt", chấm chất lượng 1–5 sao hoặc trả lại.',
      tone: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800/60',
    },
    {
      step: 'Kết thúc',
      actor: 'Hệ thống QLCV',
      action: 'Chốt Hoàn thành',
      detail: 'Cập nhật báo cáo thi đua cuối năm, tự chuyển việc phối hợp sang Đã hoàn thành và lưu AuditLog.',
      tone: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
    },
  ];

  return (
    <div
      className="rounded-xl p-4 border"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="text-xs font-semibold uppercase tracking-wide mb-3"
        style={{ color: 'var(--text-secondary)' }}
      >
        Luồng duyệt hoàn thành 2 cấp theo Quy chế (Điều 11.1 – 11.2)
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {stages.map((s, idx) => (
          <div key={s.step} className="relative flex flex-col">
            <div
              className="rounded-xl p-3.5 border flex-1 flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${s.tone}`}>
                  {s.step}
                </span>
                {idx < stages.length - 1 && (
                  <span className="hidden xl:inline-flex" style={{ color: 'var(--text-muted)' }}>
                    <IconArrowRight size={14} />
                  </span>
                )}
              </div>
              <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                {s.actor}
              </div>
              <div className="text-sm font-bold">{s.action}</div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {s.detail}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function UserGuidePage() {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [lightboxShot, setLightboxShot] = useState<GuideScreenshot | null>(null);

  const guide = useMemo(() => (user ? buildRoleGuide(user) : null), [user]);

  const filteredSections = useMemo(() => {
    if (!guide) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return guide.sections;
    return guide.sections.filter((sec) => {
      const haystack = [
        sec.title,
        sec.category,
        sec.summary,
        sec.regulationRef ?? '',
        ...sec.steps.map((s) => `${s.title} ${s.detail}`),
        ...(sec.highlights ?? []),
        ...(sec.cautions ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [guide, searchQuery]);

  useEffect(() => {
    if (!filteredSections.length) {
      setActiveSectionId('');
      return;
    }
    setActiveSectionId((prev) =>
      filteredSections.some((s) => s.id === prev) ? prev : filteredSections[0].id,
    );
  }, [filteredSections]);

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxShot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxShot(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxShot]);

  if (!user || !guide) return null;

  const scrollToSection = (id: string) => {
    setActiveSectionId(id);
    const el = document.getElementById(`guide-sec-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto pb-8">
      {/* Top Role Header & Search */}
      <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <IconBookOpen size={14} />
                Hướng dẫn sử dụng theo vai trò
              </span>
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <IconShield size={13} />
                {guide.regulationBase}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Hướng dẫn sử dụng – {guide.roleTitle}
            </h1>
            <p className="text-sm leading-relaxed max-w-3xl" style={{ color: 'var(--text-secondary)' }}>
              {guide.roleSubtitle} Hệ thống tự động hiển thị đúng{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {guide.sections.length} phần hướng dẫn
              </strong>{' '}
              tương ứng với phạm vi công việc và quyền hạn của tài khoản{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{user.fullName}</strong> (
              <code>@{user.username}</code>).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 print:hidden">
            <div className="relative min-w-[240px] sm:w-[280px]">
              <span
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              >
                <IconSearch size={16} />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh thao tác, mục hướng dẫn..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-blue-500/30"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <IconX size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border text-sm font-medium cursor-pointer hover:opacity-90 transition-opacity"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <IconPrinter size={16} />
              <span>In tài liệu</span>
            </button>
          </div>
        </div>

        {/* Active Delegation Banner (PP_DEL only) */}
        {guide.delegationNotice && (
          <div className="rounded-xl p-3.5 border border-amber-300/80 bg-amber-50/80 dark:bg-amber-950/30 dark:border-amber-700/60 flex items-start gap-3">
            <span className="mt-0.5 text-amber-600 dark:text-amber-400 shrink-0">
              <IconKey size={18} />
            </span>
            <div className="text-sm leading-relaxed text-amber-950 dark:text-amber-200">
              <span className="font-semibold">Thông báo Ủy quyền điều hành đang hiệu lực: </span>
              {guide.delegationNotice}
            </div>
          </div>
        )}

        {/* Transparent Scope & Permissions Matrix */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          <div
            className="rounded-xl p-4 border"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-2 mb-2.5">
              <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <IconCheck size={16} />
              </span>
              <h2 className="text-sm font-bold">Quyền hạn & Phạm vi thao tác của bạn</h2>
            </div>
            <ul className="space-y-2">
              {guide.allowedPowers.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  <span className="mt-1 text-emerald-600 dark:text-emerald-400 shrink-0">
                    <IconCheck size={13} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            className="rounded-xl p-4 border"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-2 mb-2.5">
              <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <IconLock size={16} />
              </span>
              <h2 className="text-sm font-bold">Giới hạn tuân thủ Quy chế làm việc</h2>
            </div>
            <ul className="space-y-2">
              {guide.strictLimits.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  <span className="mt-1 text-amber-600 dark:text-amber-400 shrink-0">
                    <IconAlert size={13} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Quick-Jump Chapter Chips (never truncated) */}
      {filteredSections.length > 0 && (
        <div className="lg:hidden surface-card rounded-2xl p-4 print:hidden">
          <div className="text-xs font-semibold uppercase tracking-wide mb-2.5" style={{ color: 'var(--text-muted)' }}>
            Mục lục nhanh ({filteredSections.length} phần)
          </div>
          <div className="flex flex-wrap gap-2">
            {filteredSections.map((sec, idx) => {
              const isActive = activeSectionId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className="text-left px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: isActive ? 'var(--accent)' : 'var(--border-subtle)',
                    color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  Phần {idx + 1}: {sec.title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content + Desktop Sticky Table of Contents */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
        {/* Desktop Sticky TOC */}
        <aside className="hidden lg:block sticky top-20 surface-card rounded-2xl p-4 print:hidden">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
              Mục lục hướng dẫn
            </span>
            <span
              className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {filteredSections.length} phần
            </span>
          </div>

          <nav className="space-y-1 max-h-[calc(100vh-12rem)] overflow-y-auto pr-1">
            {filteredSections.map((sec, idx) => {
              const Icon = SECTION_ICONS[sec.icon] ?? IconBookOpen;
              const isActive = activeSectionId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className="w-full text-left flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                    color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon size={15} className="mt-0.5 shrink-0" />
                  <span className="leading-snug">
                    <span className="font-semibold">Phần {idx + 1}.</span> {sec.title}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Sections List */}
        <div className="space-y-5 min-w-0">
          {filteredSections.length === 0 ? (
            <div className="surface-card rounded-2xl p-10 text-center space-y-2">
              <div className="text-base font-semibold">Không tìm thấy nội dung phù hợp</div>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Không có mục hướng dẫn nào khớp với từ khóa &ldquo;{searchQuery}&rdquo; trong phạm vi vai trò{' '}
                {guide.roleTitle}.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="btn-accent mt-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer"
              >
                Hiển thị toàn bộ hướng dẫn
              </button>
            </div>
          ) : (
            filteredSections.map((sec, idx) => {
              const Icon = SECTION_ICONS[sec.icon] ?? IconBookOpen;
              return (
                <section
                  key={sec.id}
                  id={`guide-sec-${sec.id}`}
                  className="surface-card rounded-2xl p-5 sm:p-6 space-y-5 scroll-mt-20 break-inside-avoid-page"
                >
                  {/* Section Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }}
                        >
                          <Icon size={14} />
                          Phần {idx + 1}
                        </span>
                        <span
                          className="text-xs font-medium px-2.5 py-0.5 rounded-lg border"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {sec.category}
                        </span>
                        {sec.regulationRef && (
                          <span
                            className="text-xs px-2.5 py-0.5 rounded-lg"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {sec.regulationRef}
                          </span>
                        )}
                        {sec.badge && (
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            {sec.badge}
                          </span>
                        )}
                      </div>

                      <h2 className="text-lg sm:text-xl font-bold leading-snug">
                        {sec.title}
                      </h2>
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {sec.summary}
                      </p>
                    </div>

                    {sec.targetHref && (
                      <Link
                        href={sec.targetHref}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border shrink-0 hover:opacity-90 transition-opacity print:hidden"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'transparent',
                          color: 'var(--accent)',
                        }}
                      >
                        <span>{sec.targetLabel ?? 'Đi tới chức năng'}</span>
                        <IconArrowRight size={15} />
                      </Link>
                    )}
                  </div>

                  {/* Optional Interactive/Themed Diagram */}
                  {sec.diagram && <GuideDiagram type={sec.diagram} />}

                  {/* Numbered Step-by-Step Instructions */}
                  <div className="space-y-3">
                    <div
                      className="text-xs font-semibold uppercase tracking-wide"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Các bước thao tác chi tiết
                    </div>
                    <ol className="space-y-2.5">
                      {sec.steps.map((step, sIdx) => (
                        <li
                          key={sIdx}
                          className="rounded-xl p-3.5 border flex items-start gap-3"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <span
                            className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5"
                            style={{
                              backgroundColor: 'var(--accent)',
                              color: 'var(--accent-fg)',
                            }}
                          >
                            {sIdx + 1}
                          </span>
                          <div className="space-y-1 min-w-0">
                            <div className="text-sm font-semibold leading-snug">
                              {step.title}
                            </div>
                            <p
                              className="text-xs sm:text-sm leading-relaxed"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {step.detail}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Real UI Screenshots */}
                  {sec.screenshots.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-semibold uppercase tracking-wide"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Hình ảnh minh họa thực tế trên hệ thống
                        </span>
                        <span className="text-xs print:hidden" style={{ color: 'var(--text-muted)' }}>
                          Nhấn vào ảnh để phóng to
                        </span>
                      </div>

                      <div
                        className={`grid gap-4 ${
                          sec.screenshots.length > 1
                            ? 'grid-cols-1 xl:grid-cols-2'
                            : 'grid-cols-1'
                        }`}
                      >
                        {sec.screenshots.map((shot) => (
                          <figure
                            key={shot.src}
                            className="rounded-xl overflow-hidden border flex flex-col"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            {/* Subtle browser window chrome */}
                            <div
                              className="px-3 py-2 border-b flex items-center justify-between gap-2"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
                                <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                              </div>
                              <span
                                className="text-[11px] font-medium truncate"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {shot.alt}
                              </span>
                              <button
                                type="button"
                                onClick={() => setLightboxShot(shot)}
                                title="Phóng to hình ảnh"
                                className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md cursor-pointer hover:opacity-80 print:hidden"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                <IconZoomIn size={12} />
                                <span>Phóng to</span>
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => setLightboxShot(shot)}
                              className="group relative block w-full text-left overflow-hidden cursor-zoom-in focus:outline-none"
                            >
                              <img
                                src={shot.src}
                                alt={shot.alt}
                                loading="lazy"
                                className="w-full h-auto block transition-transform duration-300 group-hover:scale-[1.015]"
                              />
                              <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/10 transition-colors flex items-center justify-center print:hidden">
                                <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-900/80 text-white shadow-lg">
                                  <IconZoomIn size={14} />
                                  Xem kích thước lớn
                                </span>
                              </div>
                            </button>

                            <figcaption
                              className="px-3.5 py-2.5 text-xs leading-relaxed border-t"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {shot.caption}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Highlights & Quy chế Cautions */}
                  {(sec.highlights?.length || sec.cautions?.length) && (
                    <div className="space-y-2.5">
                      {sec.highlights?.map((tip, tIdx) => (
                        <div
                          key={`h-${tIdx}`}
                          className="rounded-xl p-3.5 border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 flex items-start gap-2.5"
                        >
                          <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0">
                            <IconCheck size={16} />
                          </span>
                          <p className="text-xs sm:text-sm leading-relaxed text-emerald-950 dark:text-emerald-200">
                            <span className="font-semibold">Mẹo hữu ích: </span>
                            {tip}
                          </p>
                        </div>
                      ))}
                      {sec.cautions?.map((warn, wIdx) => (
                        <div
                          key={`c-${wIdx}`}
                          className="rounded-xl p-3.5 border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 flex items-start gap-2.5"
                        >
                          <span className="mt-0.5 text-amber-600 dark:text-amber-400 shrink-0">
                            <IconAlert size={16} />
                          </span>
                          <p className="text-xs sm:text-sm leading-relaxed text-amber-950 dark:text-amber-200">
                            <span className="font-semibold">Lưu ý theo Quy chế: </span>
                            {warn}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox Modal for Screenshots */}
      {lightboxShot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxShot.alt}
          onClick={() => setLightboxShot(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl rounded-2xl overflow-hidden shadow-2xl border flex flex-col max-h-[92vh]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{lightboxShot.alt}</div>
                <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                  Nhấn ESC hoặc ra ngoài khung để đóng
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxShot(null)}
                aria-label="Đóng xem ảnh"
                className="p-2 rounded-xl border cursor-pointer hover:opacity-80 shrink-0"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <IconX size={18} />
              </button>
            </div>
            <div className="overflow-auto p-2 sm:p-4 flex items-center justify-center bg-slate-900/5 dark:bg-black/30">
              <img
                src={lightboxShot.src}
                alt={lightboxShot.alt}
                className="max-w-full max-h-[75vh] w-auto h-auto rounded-lg shadow-md"
              />
            </div>
            <div
              className="px-4 py-3 border-t text-xs sm:text-sm leading-relaxed"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {lightboxShot.caption}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
