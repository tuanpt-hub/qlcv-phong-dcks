export const SYSTEM_ROLES = ['TP', 'PP', 'CV', 'LDS', 'ADMIN'] as const;
export type SystemRole = (typeof SYSTEM_ROLES)[number];

/**
 * Strictly 3 official department titles for annual evaluation reports (+ LDS outside department).
 * "Tổ trưởng" is a functional team assignment, never an official administrative title in reports.
 */
export const OFFICIAL_TITLES = [
  'Trưởng phòng',
  'Phó trưởng phòng',
  'Chuyên viên',
  'Lãnh đạo Sở',
] as const;
export type OfficialTitle = (typeof OFFICIAL_TITLES)[number];

export const REPORT_OFFICIAL_TITLES = [
  'Trưởng phòng',
  'Phó trưởng phòng',
  'Chuyên viên',
] as const;

export const TASK_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'PAUSED',
  'WAIT_TT',
  'WAIT_TP',
  'COMPLETED',
  'CANCELED',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/**
 * Exact 7 visual states in mandatory 1-click filter button order (PRD v2.0 Section 4.3.A).
 */
export const TASK_VISUAL_STATES = [
  'ON_TRACK',
  'DUE_SOON',
  'OVERDUE',
  'PAUSED',
  'WAIT_TT',
  'WAIT_TP',
  'COMPLETED',
] as const;
export type TaskVisualState = (typeof TASK_VISUAL_STATES)[number];

export const QUICK_UPDATE_COLORS = ['GREEN', 'YELLOW', 'RED'] as const;
export type QuickUpdateColor = (typeof QUICK_UPDATE_COLORS)[number];

export const TASK_SOURCES = ['EOFFICE', 'TP_ASSIGN', 'TT_ASSIGN', 'SELF'] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];

export const TASK_TYPES = [
  'TTHC',
  'CHI_DAO',
  'BAO_CAO',
  'KIEM_TRA',
  'PHOI_HOP',
  'KHAC',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_PRIORITIES = ['URGENT', 'HIGH', 'NORMAL', 'LOW'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const RESULT_DOC_STATUSES = ['SUBMITTED_LDS', 'ISSUED'] as const;
export type ResultDocStatus = (typeof RESULT_DOC_STATUSES)[number];

export const LOG_TYPES = [
  'PROGRESS',
  'COMMENT',
  'COORD_OPINION',
  'LDS_DIRECTIVE',
  'STATUS',
  'ASSIGN',
] as const;
export type LogType = (typeof LOG_TYPES)[number];

export const TEAM_TYPES = ['REGULAR', 'PROJECT'] as const;
export type TeamType = (typeof TEAM_TYPES)[number];

export const DELEGATION_STATUSES = [
  'SCHEDULED',
  'ACTIVE',
  'REVOKED',
  'EXPIRED',
] as const;
export type DelegationStatus = (typeof DELEGATION_STATUSES)[number];

export const ACTION_CODES = [
  'assign_any',
  'import_eoffice',
  'create_team',
  'change_team_leader',
  'edit_team',
  'assign_in_team',
  'self_create_task',
  'edit_task_execution',
  'report_complete',
  'give_coord_opinion',
  'approve_tt',
  'approve_tp',
  'cancel_task',
  'edit_own_schedule',
  'approve_schedule',
  'edit_mine',
  'delete_mine',
  'undo_mine',
  'manage_delegation',
  'admin_system',
  'give_lds_directive',
] as const;
export type ActionCode = (typeof ACTION_CODES)[number];
