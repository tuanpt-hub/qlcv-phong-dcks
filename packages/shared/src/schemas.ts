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
