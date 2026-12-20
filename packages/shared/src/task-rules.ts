import {
  QuickUpdateColor,
  SystemRole,
  TaskStatus,
  TaskVisualState,
} from './enums';

export interface VisualStateMeta {
  key: TaskVisualState;
  label: string;
  shortLabel: string;
  hex: string;
  lightBg: string;
  lightText: string;
  lightBorder: string;
  darkBg: string;
  darkText: string;
  darkBorder: string;
  excelArgb: string;
}

/**
 * 7-color visual state palette in exact 1-click button order (PRD v2.0 Section 4.3.A).
 */
export const VISUAL_STATE_META: Record<TaskVisualState, VisualStateMeta> = {
  ON_TRACK: {
    key: 'ON_TRACK',
    label: 'Trong hạn',
    shortLabel: 'Trong hạn',
    hex: '#10B981',
    lightBg: '#ECFDF5',
    lightText: '#047857',
    lightBorder: '#A7F3D0',
    darkBg: 'rgba(16, 185, 129, 0.14)',
    darkText: '#34D399',
    darkBorder: 'rgba(16, 185, 129, 0.35)',
    excelArgb: 'FFECFDF5',
  },
  DUE_SOON: {
    key: 'DUE_SOON',
    label: 'Sắp hạn',
    shortLabel: 'Sắp hạn',
    hex: '#F59E0B',
    lightBg: '#FFFBEB',
    lightText: '#B45309',
    lightBorder: '#FDE68A',
    darkBg: 'rgba(245, 158, 11, 0.14)',
    darkText: '#FBBF24',
    darkBorder: 'rgba(245, 158, 11, 0.35)',
    excelArgb: 'FFFFFBEB',
  },
  OVERDUE: {
    key: 'OVERDUE',
    label: 'Quá hạn',
    shortLabel: 'Quá hạn',
    hex: '#EF4444',
    lightBg: '#FEF2F2',
    lightText: '#B91C1C',
    lightBorder: '#FECACA',
    darkBg: 'rgba(239, 68, 68, 0.15)',
    darkText: '#F87171',
    darkBorder: 'rgba(239, 68, 68, 0.38)',
    excelArgb: 'FFFEF2F2',
  },
  PAUSED: {
    key: 'PAUSED',
    label: 'Tạm dừng',
    shortLabel: 'Tạm dừng',
    hex: '#6B7280',
    lightBg: '#F3F4F6',
    lightText: '#374151',
    lightBorder: '#D1D5DB',
    darkBg: 'rgba(107, 114, 128, 0.18)',
    darkText: '#9CA3AF',
    darkBorder: 'rgba(107, 114, 128, 0.38)',
    excelArgb: 'FFF3F4F6',
  },
  WAIT_TT: {
    key: 'WAIT_TT',
    label: 'Chờ TT duyệt',
    shortLabel: 'Chờ TT duyệt',
    hex: '#14B8A6',
    lightBg: '#F0FDFA',
    lightText: '#0F766E',
    lightBorder: '#99F6E4',
    darkBg: 'rgba(20, 184, 166, 0.15)',
    darkText: '#2DD4BF',
    darkBorder: 'rgba(20, 184, 166, 0.38)',
    excelArgb: 'FFF0FDFA',
  },
  WAIT_TP: {
    key: 'WAIT_TP',
    label: 'Chờ TP duyệt',
    shortLabel: 'Chờ TP duyệt',
    hex: '#8B5CF6',
    lightBg: '#F5F3FF',
    lightText: '#6D28D9',
    lightBorder: '#DDD6FE',
    darkBg: 'rgba(139, 92, 246, 0.16)',
    darkText: '#A78BFA',
    darkBorder: 'rgba(139, 92, 246, 0.4)',
    excelArgb: 'FFF5F3FF',
  },
  COMPLETED: {
    key: 'COMPLETED',
    label: 'Hoàn thành',
    shortLabel: 'Hoàn thành',
    hex: '#3B82F6',
    lightBg: '#EFF6FF',
    lightText: '#1D4ED8',
    lightBorder: '#BFDBFE',
    darkBg: 'rgba(59, 130, 246, 0.15)',
    darkText: '#60A5FA',
    darkBorder: 'rgba(59, 130, 246, 0.38)',
    excelArgb: 'FFEFF6FF',
  },
};

/**
 * Formats a Date into YYYY-MM-DD in Vietnam timezone (UTC+7) to avoid midnight drift.
 */
export function toVietnamDateKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(d);
}

/**
 * Signed whole calendar-day difference: dateKeyA - dateKeyB (in Vietnam timezone).
 */
export function calendarDaysDiff(dateA: Date | string, dateB: Date | string): number {
  const [ya, ma, da] = toVietnamDateKey(dateA).split('-').map(Number);
  const [yb, mb, db] = toVietnamDateKey(dateB).split('-').map(Number);
  const utcA = Date.UTC(ya, ma - 1, da);
  const utcB = Date.UTC(yb, mb - 1, db);
  return Math.round((utcA - utcB) / 86_400_000);
}

/**
 * Computes the 7-color visual state of a task (PRD v2.0 Section 4.3.A).
 * Priority: COMPLETED -> WAIT_TT / WAIT_TP -> PAUSED -> OVERDUE -> DUE_SOON (<= 3 days) -> ON_TRACK.
 */
export function computeTaskVisualState(
  task: { status: TaskStatus; dueDate: Date | string | null },
  now: Date = new Date(),
): TaskVisualState {
  if (task.status === 'COMPLETED') return 'COMPLETED';
  if (task.status === 'WAIT_TT') return 'WAIT_TT';
  if (task.status === 'WAIT_TP') return 'WAIT_TP';
  if (task.status === 'PAUSED' || task.status === 'CANCELED') return 'PAUSED';

  if (!task.dueDate) return 'ON_TRACK';

  const daysRemaining = calendarDaysDiff(task.dueDate, now);
  if (daysRemaining < 0) return 'OVERDUE';
  if (daysRemaining <= 3) return 'DUE_SOON';
  return 'ON_TRACK';
}

/**
 * Computes the 3-color daily quick update indicator (PRD v2.0 Section 4.3.B & Điều 12.1).
 * - GREEN: updated today (diff === 0)
 * - YELLOW: last updated yesterday (diff === -1) — not yet updated today
 * - RED: last updated >= 2 days ago (diff <= -2) or never updated
 */
export function computeQuickUpdateColor(
  lastProgressUpdatedAt: Date | string | null | undefined,
  now: Date = new Date(),
): QuickUpdateColor {
  if (!lastProgressUpdatedAt) return 'RED';
  const diff = calendarDaysDiff(lastProgressUpdatedAt, now);
  if (diff >= 0) return 'GREEN';
  if (diff === -1) return 'YELLOW';
  return 'RED';
}

/**
 * 2-Level Completion Approval Routing (Quy chế Điều 6.2, 11.3, 11.4).
 * Routes straight to WAIT_TP if:
 * - Task does not belong to any team, OR
 * - Team leader is Trưởng phòng (e.g. Tổ 1 KH 403, Tổ 2 Cát), OR
 * - Task owner is Phó Trưởng phòng or Trưởng phòng, OR
 * - Task owner is themselves the Tổ trưởng of that team.
 * Otherwise routes to WAIT_TT.
 */
export function resolveReportTargetStatus(params: {
  ownerId: string;
  ownerRole: SystemRole;
  teamId: string | null;
  teamLeaderId: string | null;
  teamLeaderRole: SystemRole | null;
}): 'WAIT_TT' | 'WAIT_TP' {
  if (!params.teamId) return 'WAIT_TP';
  if (params.teamLeaderRole === 'TP') return 'WAIT_TP';
  if (params.ownerRole === 'PP' || params.ownerRole === 'TP') return 'WAIT_TP';
  if (params.teamLeaderId && params.ownerId === params.teamLeaderId) return 'WAIT_TP';
  return 'WAIT_TT';
}

/**
 * Password strength validator per PRD TK-03:
 * Minimum 8 chars, at least 1 uppercase, 1 lowercase, 1 digit, 1 special character.
 */
export function validatePasswordStrength(password: string): {
  valid: boolean;
  message?: string;
} {
  if (password.length < 8) {
    return { valid: false, message: 'Mật khẩu phải có tối thiểu 8 ký tự.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: 'Mật khẩu phải có ít nhất 01 chữ in hoa.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: 'Mật khẩu phải có ít nhất 01 chữ thường.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'Mật khẩu phải có ít nhất 01 chữ số.' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, message: 'Mật khẩu phải có ít nhất 01 ký tự đặc biệt.' };
  }
  return { valid: true };
}
