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
  id: z.string().uuid().optional().nullable(),
  createNew: z.boolean().optional(),
  userId: z.string().uuid().optional(),
  weekStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày đầu tuần phải theo định dạng YYYY-MM-DD'),
  dayOfWeek: z.number().int().min(0).max(6),
  slot: z.enum(['AM', 'PM']).optional(),
  startTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ bắt đầu phải theo định dạng HH:MM (VD: 08:00, 14:30)')
    .optional()
    .nullable()
    .or(z.literal('')),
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

// ========================
// SPRINT 3: M07 TTHC Engine & Pause Clock
// ========================
export const ProcedureStepSchema = z.object({
  order: z.number().int().min(1),
  name: z.string().trim().min(2).max(255),
  workingDays: z.number().int().min(1).max(180),
});

export const UpsertProcedureSchema = z.object({
  name: z.string().trim().min(3).max(255),
  steps: z.array(ProcedureStepSchema).min(1),
  defaultChecklist: z.array(ChecklistItemSchema).default([]),
});

export const UpsertHolidaySchema = z.object({
  holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày lễ phải theo định dạng YYYY-MM-DD'),
  name: z.string().trim().min(2).max(150),
});

export const MoveTthcStepSchema = z.object({
  stepIndex: z.number().int().min(0),
  note: z.string().max(1000).optional().nullable(),
});

export const PauseTaskSchema = z.object({
  docNo: z.string().trim().min(2, 'Bắt buộc nhập số, ký hiệu văn bản tạm dừng/bổ sung hồ sơ').max(120),
  reason: z.string().trim().min(3, 'Bắt buộc nhập lý do tạm dừng đồng hồ').max(1000),
  startedAt: z.string().optional().nullable(),
});
export type PauseTaskInput = z.infer<typeof PauseTaskSchema>;

export const ResumeTaskSchema = z.object({
  resumedAt: z.string().optional().nullable(),
  note: z.string().max(1000).optional().nullable(),
});

// ========================
// SPRINT 3: M08 Working Groups (Tổ công tác)
// ========================
export const TeamMilestoneSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(2).max(255),
  dueDate: z.string().min(8),
  done: z.boolean().default(false),
});
export type TeamMilestone = z.infer<typeof TeamMilestoneSchema>;

export const CreateTeamSchema = z.object({
  name: z.string().trim().min(3, 'Tên Tổ công tác tối thiểu 3 ký tự').max(200),
  type: z.enum(['REGULAR', 'PROJECT']).default('PROJECT'),
  description: z.string().trim().max(1000).optional().nullable(),
  leaderId: z.string().uuid('Bắt buộc chỉ định Tổ trưởng'),
  coordinatorId: z.string().uuid().optional().nullable(),
  memberIds: z.array(z.string().uuid()).default([]),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  milestones: z.array(TeamMilestoneSchema).default([]),
});
export type CreateTeamInput = z.infer<typeof CreateTeamSchema>;

export const UpdateTeamSchema = z.object({
  name: z.string().trim().min(3).max(200).optional(),
  type: z.enum(['REGULAR', 'PROJECT']).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  leaderId: z.string().uuid().optional(),
  coordinatorId: z.string().uuid().nullable().optional(),
  memberIds: z.array(z.string().uuid()).optional(),
  progressPct: z.number().int().min(0).max(100).optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  milestones: z.array(TeamMilestoneSchema).optional(),
});
export type UpdateTeamInput = z.infer<typeof UpdateTeamSchema>;

// ========================
// SPRINT 4 + UPGRADE: M09 Mines Database & Mineral Type Catalog
// ========================
export const DEFAULT_MINE_GROUPS = [
  'Đất san lấp',
  'Cát',
  'Đá xây dựng',
  'Khoáng sản khác',
  'Thu hồi đất san lấp',
  'Thu hồi đá',
] as const;

export const MINE_RECORD_TYPES = [
  { value: 'GIAY_PHEP', label: 'Giấy phép khai thác' },
  { value: 'THU_HOI', label: 'Giấy xác nhận thu hồi' },
] as const;
export type MineRecordType = (typeof MINE_RECORD_TYPES)[number]['value'];

export const MINE_STATUS_OPTIONS = [
  { value: 'DANG_HOAT_DONG', label: 'Đang hoạt động', tone: 'emerald' },
  { value: 'CHUA_HOAT_DONG', label: 'Chưa hoạt động / Chưa thuê đất', tone: 'amber' },
  { value: 'DUNG_HOAT_DONG', label: 'Dừng hoạt động', tone: 'rose' },
  { value: 'HET_TRU_LUONG', label: 'Hết trữ lượng', tone: 'orange' },
  { value: 'DONG_CUA_MO', label: 'Đóng cửa mỏ', tone: 'slate' },
  { value: 'TRA_GIAY_PHEP', label: 'Trả / Thu hồi GP', tone: 'purple' },
] as const;
export type MineStatusCode = (typeof MINE_STATUS_OPTIONS)[number]['value'];

export const MINE_GRANT_METHODS = [
  'Đấu giá',
  'Không đấu giá',
  '66.4',
  'Thu hồi dự án',
  'Khác',
] as const;

export const CreateMineralTypeSchema = z.object({
  name: z.string().trim().min(2, 'Nhập tên loại khoáng sản (tối thiểu 2 ký tự)').max(180),
  groupName: z.string().trim().min(2, 'Nhập nhóm mỏ / phụ lục').max(80),
  unit: z.string().trim().min(1).max(40).default('m3'),
  color: z.string().trim().max(30).optional().nullable(),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  description: z.string().trim().max(300).optional().nullable(),
});
export type CreateMineralTypeInput = z.infer<typeof CreateMineralTypeSchema>;

export const UpdateMineralTypeSchema = z.object({
  name: z.string().trim().min(2).max(180).optional(),
  groupName: z.string().trim().min(2).max(80).optional(),
  unit: z.string().trim().min(1).max(40).optional(),
  color: z.string().trim().max(30).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  syncMines: z.boolean().optional(),
});
export type UpdateMineralTypeInput = z.infer<typeof UpdateMineralTypeSchema>;

export const UpsertMineSchema = z.object({
  recordType: z.enum(['GIAY_PHEP', 'THU_HOI']).default('GIAY_PHEP'),
  mineGroup: z.string().trim().min(1).max(80).default('Đất san lấp'),
  name: z.string().trim().min(2, 'Nhập tên mỏ / địa chỉ dự án').max(500),
  mineralType: z.string().trim().min(2, 'Chọn hoặc nhập loại khoáng sản').max(180),
  commune: z.string().trim().min(1, 'Nhập xã/phường theo địa bàn mới').max(255),
  oldDistrict: z.string().trim().max(150).optional().nullable(),
  areaM2: z.number().nonnegative().optional().nullable(),
  areaHa: z.number().nonnegative().optional().nullable(),
  coordsVn2000: z.string().trim().max(1000).optional().nullable(),
  companyName: z.string().trim().max(400).optional().nullable(),
  licenseNo: z.string().trim().max(600).optional().nullable(),
  issuer: z.string().trim().max(150).optional().nullable(),
  issueDate: z.string().optional().nullable(),
  licenseDuration: z.string().trim().max(150).optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  expiryDateText: z.string().trim().max(120).optional().nullable(),
  reserveTotal: z.string().trim().max(255).optional().nullable(),
  reserveTotalNum: z.number().nonnegative().optional().nullable(),
  reserveRemaining: z.string().trim().max(255).optional().nullable(),
  capacityYear: z.string().trim().max(255).optional().nullable(),
  capacityYearNum: z.number().nonnegative().optional().nullable(),
  capacity2027: z.string().trim().max(150).optional().nullable(),
  capacity2027Num: z.number().nonnegative().optional().nullable(),
  grantMethod: z.string().trim().max(120).optional().nullable(),
  status: z.string().trim().max(60).default('DANG_HOAT_DONG'),
  statusDetail: z.string().trim().max(400).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  ownerId: z.string().uuid().optional().nullable(),
});
export type UpsertMineInput = z.infer<typeof UpsertMineSchema>;

// ========================
// ADMIN: User Management & Granular Permissions
// ========================
export const PermissionOverridesSchema = z.record(z.string(), z.boolean().nullable());

export const AdminCreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .max(64)
    .regex(/^[a-z0-9._-]+$/, 'Tên đăng nhập chỉ gồm chữ thường không dấu, số và ký tự . _ -'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(128),
  fullName: z.string().trim().min(2, 'Nhập họ và tên').max(150),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(180),
  phoneZalo: z.string().trim().max(20).optional().nullable(),
  systemRole: z.enum(['TP', 'PP', 'CV', 'LDS', 'ADMIN']),
  officialTitle: z.enum([
    'Trưởng phòng',
    'Phó trưởng phòng',
    'Chuyên viên',
    'Lãnh đạo Sở',
  ]),
  areaSummary: z.string().trim().max(255).optional().nullable(),
  communesList: z.string().trim().max(2000).optional().nullable(),
  memberTeamIds: z.array(z.string().uuid()).default([]),
  permissionOverrides: PermissionOverridesSchema.default({}),
});
export type AdminCreateUserInput = z.infer<typeof AdminCreateUserSchema>;

export const AdminUpdateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(180).optional(),
  phoneZalo: z.string().trim().max(20).nullable().optional(),
  systemRole: z.enum(['TP', 'PP', 'CV', 'LDS', 'ADMIN']).optional(),
  officialTitle: z
    .enum(['Trưởng phòng', 'Phó trưởng phòng', 'Chuyên viên', 'Lãnh đạo Sở'])
    .optional(),
  areaSummary: z.string().trim().max(255).nullable().optional(),
  communesList: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().optional(),
  memberTeamIds: z.array(z.string().uuid()).optional(),
  permissionOverrides: PermissionOverridesSchema.optional(),
});
export type AdminUpdateUserInput = z.infer<typeof AdminUpdateUserSchema>;

export const AdminResetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Mật khẩu mới tối thiểu 8 ký tự').max(128),
});


