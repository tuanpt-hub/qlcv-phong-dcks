import { z } from 'zod';
import {
  LOG_TYPES,
  RESULT_DOC_STATUSES,
  TASK_PRIORITIES,
  TASK_TYPES,
} from './enums';

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1).max(300),
  done: z.boolean(),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const LoginSchema = z.object({
  username: z.string().trim().min(2).max(64),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const CreateTaskSchema = z.object({
  title: z.string().trim().min(3, 'Tên nhiệm vụ tối thiểu 3 ký tự').max(500),
  type: z.enum(TASK_TYPES).default('CHI_DAO'),
  priority: z.enum(TASK_PRIORITIES).default('NORMAL'),
  parentTaskId: z.string().uuid().optional().nullable(),
  docInNo: z.string().trim().max(120).optional().nullable(),
  oneStopCode: z.string().trim().max(120).optional().nullable(),
  orgName: z.string().trim().max(255).optional().nullable(),
  mineId: z.string().uuid().optional().nullable(),
  procedureId: z.string().uuid().optional().nullable(),
  ownerId: z.string().uuid(),
  coOwnerIds: z.array(z.string().uuid()).default([]),
  watcherIds: z.array(z.string().uuid()).default([]),
  teamId: z.string().uuid().optional().nullable(),
  startDate: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  checklist: z.array(ChecklistItemSchema).default([]),
  isSelfCreated: z.boolean().optional(),
});
export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;

export const UpdateTaskExecutionSchema = z.object({
  title: z.string().trim().min(3).max(500).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: z.string().optional(),
  ownerId: z.string().uuid().optional(),
  coOwnerIds: z.array(z.string().uuid()).optional(),
  teamId: z.string().uuid().nullable().optional(),
  progressPct: z.number().int().min(0).max(100).optional(),
  hasBlocker: z.boolean().optional(),
  blockerNote: z.string().max(1000).nullable().optional(),
  checklist: z.array(ChecklistItemSchema).optional(),
  note: z.string().max(1000).optional(),
});
export type UpdateTaskExecutionInput = z.infer<typeof UpdateTaskExecutionSchema>;

export const QuickUpdateItemSchema = z.object({
  taskId: z.string().uuid(),
  progressPct: z.number().int().min(0).max(100),
  hasBlocker: z.boolean().default(false),
  blockerNote: z.string().max(1000).optional().nullable(),
  note: z.string().max(1000).optional().nullable(),
});
export type QuickUpdateItemInput = z.infer<typeof QuickUpdateItemSchema>;

export const ResultDocInputSchema = z.object({
  docNo: z.string().trim().min(2, 'Nhập số, ký hiệu văn bản eOffice').max(120),
  docDate: z.string().min(8, 'Nhập ngày ban hành/trình ký'),
  summary: z.string().trim().min(3, 'Nhập trích yếu văn bản').max(500),
  eofficeStatus: z.enum(RESULT_DOC_STATUSES),
});

export const ReportCompleteSchema = z.object({
  resultDocs: z
    .array(ResultDocInputSchema)
    .min(1, 'Bắt buộc nhập ít nhất 01 văn bản kết quả trên eOffice (không tải tệp).'),
  note: z.string().max(1000).optional().nullable(),
});
export type ReportCompleteInput = z.infer<typeof ReportCompleteSchema>;

export const ApproveTtSchema = z.object({
  ttNote: z.string().max(1000).optional().nullable(),
});

export const ReturnTaskSchema = z.object({
  reason: z.string().trim().min(3, 'Bắt buộc nhập lý do trả lại').max(1000),
});

export const ApproveTpSchema = z.object({
  qualityRating: z.number().int().min(1).max(5),
  tpNote: z.string().max(1000).optional().nullable(),
});

export const CancelTaskSchema = z.object({
  cancelReason: z.string().trim().min(3, 'Bắt buộc nhập lý do hủy nhiệm vụ').max(1000),
});

export const CreateLogSchema = z.object({
  logType: z.enum(LOG_TYPES),
  content: z.string().trim().min(1, 'Nội dung không được để trống').max(2000),
});

// ========================
// SPRINT 2: M04 eOffice Importer
// ========================
export const EofficeMappingSchema = z.object({
  titleCol: z.string().min(1, 'Chọn cột Trích yếu / Nội dung công việc'),
  docInNoCol: z.string().optional().nullable(),
  docDateCol: z.string().optional().nullable(),
  orgNameCol: z.string().optional().nullable(),
  dueDateCol: z.string().optional().nullable(),
  priorityCol: z.string().optional().nullable(),
  oneStopCodeCol: z.string().optional().nullable(),
});
export type EofficeMappingConfig = z.infer<typeof EofficeMappingSchema>;

export const SaveEofficeMappingSchema = z.object({
  name: z.string().trim().min(2).max(150),
  mapping: EofficeMappingSchema,
  isDefault: z.boolean().default(false),
});

export const EofficePreviewRowInputSchema = z.record(z.string(), z.unknown());

export const EofficePreviewRequestSchema = z.object({
  rows: z.array(EofficePreviewRowInputSchema).min(1, 'Không có dòng dữ liệu nào để xem trước.'),
  mapping: EofficeMappingSchema,
});

export const EofficeCommitItemSchema = z.object({
  title: z.string().trim().min(3).max(500),
  docInNo: z.string().trim().max(120).optional().nullable(),
  oneStopCode: z.string().trim().max(120).optional().nullable(),
  orgName: z.string().trim().max(255).optional().nullable(),
  type: z.enum(TASK_TYPES).default('CHI_DAO'),
  priority: z.enum(TASK_PRIORITIES).default('NORMAL'),
  ownerId: z.string().uuid('Bắt buộc chọn người chủ trì'),
  coOwnerIds: z.array(z.string().uuid()).default([]),
  teamId: z.string().uuid().optional().nullable(),
  dueDate: z.string().optional().nullable(),
});

export const EofficeCommitRequestSchema = z.object({
  items: z.array(EofficeCommitItemSchema).min(1, 'Chọn ít nhất 01 dòng để nhập vào hệ thống.'),
});

// ========================
// SPRINT 2: M05 Weekly Schedule
// ========================
export const SCHEDULE_TYPES = [
  'CONG_TAC',
  'HOP',
  'KIEM_TRA_THUC_DIA',
  'TRUC_CO_QUAN',
  'NGHI_PHEP',
  'KHONG_CO_LICH',
] as const;
export type ScheduleType = (typeof SCHEDULE_TYPES)[number];

export const UpsertScheduleSlotSchema = z.object({
  userId: z.string().uuid().optional(),
  weekStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày đầu tuần phải theo định dạng YYYY-MM-DD'),
  dayOfWeek: z.number().int().min(0).max(6),
  slot: z.enum(['AM', 'PM']),
  type: z.enum(SCHEDULE_TYPES),
  content: z.string().trim().max(500),
  taskId: z.string().uuid().optional().nullable(),
});
export type UpsertScheduleSlotInput = z.infer<typeof UpsertScheduleSlotSchema>;

export const ApproveScheduleWeekSchema = z.object({
  weekStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày đầu tuần phải theo định dạng YYYY-MM-DD'),
});

// ========================
// SPRINT 2: M06 Delegation (Điều 5.7)
// ========================
export const DelegationPermissionsSchema = z.object({
  assign: z.boolean().default(false),
  approve: z.boolean().default(false),
  schedule: z.boolean().default(false),
  reports: z.boolean().default(false),
});

export const CreateDelegationSchema = z.object({
  delegateeId: z.string().uuid('Chọn Phó Trưởng phòng nhận ủy quyền'),
  startsAt: z.string().min(8, 'Nhập thời điểm bắt đầu'),
  endsAt: z.string().min(8, 'Nhập thời điểm kết thúc'),
  reason: z.string().trim().min(3, 'Nhập lý do ủy quyền (VD: đi công tác, nghỉ phép)').max(500),
  permissions: DelegationPermissionsSchema,
});
export type CreateDelegationInput = z.infer<typeof CreateDelegationSchema>;

