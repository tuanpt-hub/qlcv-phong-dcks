import { ActionCode, SystemRole } from './enums';

export interface ActionMeta {
  code: ActionCode;
  group: string;
  label: string;
  regulationRef: string;
  sensitive?: boolean;
}

export const ACTION_CATALOG: ActionMeta[] = [
  { code: 'assign_any', group: 'Giao việc & eOffice', label: 'Giao / điều phối việc toàn Phòng', regulationRef: 'Đ5.1, Đ5.7' },
  { code: 'import_eoffice', group: 'Giao việc & eOffice', label: 'Nhập nhiệm vụ hàng loạt từ eOffice (4 bước)', regulationRef: 'Đ5.1, Đ5.7' },
  { code: 'self_create_task', group: 'Giao việc & eOffice', label: 'Tự thêm nhiệm vụ phát sinh cho bản thân', regulationRef: 'Đ9.3' },
  { code: 'cancel_task', group: 'Giao việc & eOffice', label: 'Hủy nhiệm vụ (khóa mã NV)', regulationRef: 'Đ5.4', sensitive: true },

  { code: 'create_team', group: 'Tổ công tác', label: 'Thành lập Tổ công tác mới', regulationRef: 'Đ5.2, Đ7.1' },
  { code: 'edit_team', group: 'Tổ công tác', label: 'Chỉnh sửa thông tin & thành viên Tổ', regulationRef: 'Đ7.2' },
  { code: 'assign_in_team', group: 'Tổ công tác', label: 'Giao việc trong phạm vi Tổ công tác', regulationRef: 'Đ7.2' },
  { code: 'change_team_leader', group: 'Tổ công tác', label: 'Chỉ định / thay đổi Tổ trưởng', regulationRef: 'Đ5.2, Đ7.1', sensitive: true },

  { code: 'edit_task_execution', group: 'Xử lý & Duyệt 2 cấp', label: 'Cập nhật tiến độ, checklist, chuyển bước & tạm dừng', regulationRef: 'Đ8.1, Đ8.2' },
  { code: 'report_complete', group: 'Xử lý & Duyệt 2 cấp', label: 'Báo cáo hoàn thành bằng số VB eOffice', regulationRef: 'Đ11.1' },
  { code: 'give_coord_opinion', group: 'Xử lý & Duyệt 2 cấp', label: 'Ghi ý kiến phối hợp / kiểm soát 24h', regulationRef: 'Đ6.2, Đ10.3' },
  { code: 'approve_tt', group: 'Xử lý & Duyệt 2 cấp', label: 'Xác nhận / trả lại cấp Tổ trưởng', regulationRef: 'Đ7.4, Đ11.2' },
  { code: 'approve_tp', group: 'Xử lý & Duyệt 2 cấp', label: 'Xác nhận hoàn thành cấp Trưởng phòng & chấm 1–5★', regulationRef: 'Đ5.4, Đ12.3', sensitive: true },
  { code: 'give_lds_directive', group: 'Xử lý & Duyệt 2 cấp', label: 'Ghi ý kiến chỉ đạo Lãnh đạo', regulationRef: 'Đ15' },

  { code: 'edit_own_schedule', group: 'Lịch tuần & CSDL Mỏ', label: 'Đăng ký / chỉnh sửa lịch công tác cá nhân', regulationRef: 'Đ13.1' },
  { code: 'approve_schedule', group: 'Lịch tuần & CSDL Mỏ', label: 'Phê duyệt lịch công tác tuần toàn Phòng', regulationRef: 'Đ13.1' },
  { code: 'edit_mine', group: 'Lịch tuần & CSDL Mỏ', label: 'Thêm / chỉnh sửa CSDL Mỏ khoáng sản dùng chung', regulationRef: 'Đ14.2' },
  { code: 'undo_mine', group: 'Lịch tuần & CSDL Mỏ', label: 'Hoàn tác lịch sử chỉnh sửa mỏ', regulationRef: 'Đ14.2', sensitive: true },
  { code: 'delete_mine', group: 'Lịch tuần & CSDL Mỏ', label: 'Xóa mềm hồ sơ mỏ khoáng sản', regulationRef: 'Đ14.2', sensitive: true },

  { code: 'manage_delegation', group: 'Ủy quyền & Quản trị', label: 'Thiết lập / hủy ủy quyền điều hành (Đ5.7)', regulationRef: 'Đ5.7', sensitive: true },
  { code: 'admin_system', group: 'Ủy quyền & Quản trị', label: 'Quản trị người dùng, phân quyền & Nhật ký hệ thống', regulationRef: 'Phụ lục I.1đ', sensitive: true },
];

export interface DelegationPermissions {
  assign: boolean;
  approve: boolean;
  schedule: boolean;
  reports: boolean;
}

export interface ActiveDelegation {
  id: string;
  delegatorId: string;
  delegateeId: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  permissions: DelegationPermissions;
}

export type PermissionOverrides = Partial<Record<ActionCode, boolean>>;

export interface ActorContext {
  id: string;
  systemRole: SystemRole;
  ledTeamIds: string[];
  memberTeamIds: string[];
  activeDelegation?: ActiveDelegation | null;
  permissionOverrides?: PermissionOverrides | null;
}

export interface RbacResourceContext {
  teamId?: string | null;
  teamLeaderId?: string | null;
  teamMemberIds?: string[];
  ownerId?: string | null;
  coOwnerIds?: string[];
  targetAssigneeId?: string | null;
}

export interface RbacDecision {
  allowed: boolean;
  reason?: string;
  regulationRef?: string;
}

export type EffectiveRoleBadge = 'TP' | 'PP_DEL' | 'PP' | 'TT' | 'CV' | 'LDS' | 'ADMIN';

/**
 * Resolves the effective operational role badge for UI display & scope inspection.
 */
export function getEffectiveRole(actor: ActorContext): EffectiveRoleBadge {
  if (actor.systemRole === 'TP') return 'TP';
  if (actor.systemRole === 'ADMIN') return 'ADMIN';
  if (actor.systemRole === 'LDS') return 'LDS';
  if (actor.systemRole === 'PP') {
    return actor.activeDelegation ? 'PP_DEL' : 'PP';
  }
  if (actor.systemRole === 'CV' && actor.ledTeamIds.length > 0) {
    return 'TT';
  }
  return 'CV';
}

function allow(): RbacDecision {
  return { allowed: true };
}

function deny(reason: string, regulationRef: string): RbacDecision {
  return { allowed: false, reason, regulationRef };
}

/**
 * Single source of truth for RBAC & anti-privilege-escalation checks (PRD v2.0 Section 3.2).
 * Used identically by NestJS Server-Side RBAC Guard Middleware and Next.js UI.
 */
/**
 * Actions that are strictly scoped to a specific resource (team ownership, task ownership, self-assignment).
 * Even when permissionOverrides[action] === true, resource-level scope invariants MUST still hold
 * unless the user also holds room-wide authority (TP, active delegation, or assign_any override).
 */
const RESOURCE_SCOPED_ACTIONS = new Set<ActionCode>([
  'edit_team',
  'assign_in_team',
  'self_create_task',
  'edit_task_execution',
  'report_complete',
  'give_coord_opinion',
  'approve_tt',
]);

export function canDo(
  actor: ActorContext,
  action: ActionCode,
  ctx: RbacResourceContext = {},
): RbacDecision {
  // Explicit per-user revocation ALWAYS wins immediately
  const explicitOverride = actor.permissionOverrides?.[action];
  if (explicitOverride === false) {
    return deny(
      'Quyền thao tác này đã bị Quản trị viên thu hồi đối với tài khoản của bạn.',
      'Phân quyền chi tiết bởi Quản trị viên',
    );
  }

  const role = actor.systemRole;
  const isTP = role === 'TP';
  const isAdmin = role === 'ADMIN';
  const isPP = role === 'PP';
  const isLDS = role === 'LDS';
  // Quy chế Điều 5.7: ONLY Phó Trưởng phòng can hold active delegation from Trưởng phòng
  const del = isPP && actor.activeDelegation ? actor.activeDelegation.permissions : null;
  const isLeaderOfTargetTeam = Boolean(
    ctx.teamId && (actor.ledTeamIds.includes(ctx.teamId) || ctx.teamLeaderId === actor.id),
  );
  const isOwner = Boolean(ctx.ownerId && ctx.ownerId === actor.id);

  // Điều 15: Lãnh đạo Sở is strictly read-only except posting directive comments (cannot be overridden!)
  if (isLDS) {
    if (action === 'give_lds_directive') return allow();
    return deny(
      'Lãnh đạo Sở chỉ có quyền xem toàn Phòng và ghi ý kiến chỉ đạo, không thực hiện thao tác chỉnh sửa nghiệp vụ.',
      'Điều 15 Quy chế làm việc',
    );
  }

  // Room-wide (unscoped) actions can be explicitly granted via permissionOverrides
  if (explicitOverride === true && !RESOURCE_SCOPED_ACTIONS.has(action)) {
    return allow();
  }

  // If user was explicitly granted room-wide assign_any, treat as room coordinator for execution/team edits
  const hasAssignAnyOverride = actor.permissionOverrides?.assign_any === true;

  switch (action) {
    case 'assign_any':
      if (isTP || del?.assign) return allow();
      return deny(
        'Chỉ Trưởng phòng hoặc Phó Trưởng phòng được ủy quyền giao việc mới có thẩm quyền phân công nhiệm vụ toàn Phòng.',
        'Điều 5.1, Điều 5.7 Quy chế làm việc',
      );

    case 'import_eoffice':
      if (isTP || del?.assign) return allow();
      return deny(
        'Chỉ Trưởng phòng hoặc Phó Trưởng phòng được ủy quyền giao việc mới được nhập nhiệm vụ từ eOffice.',
        'Điều 5.1, Điều 5.7 Quy chế làm việc',
      );

    case 'create_team':
      if (isTP || del?.assign) return allow();
      return deny(
        'Chỉ Trưởng phòng hoặc Phó Trưởng phòng được ủy quyền mới có quyền thành lập Tổ công tác mới.',
        'Điều 5.2, Điều 7.1 Quy chế làm việc',
      );

    case 'change_team_leader':
      if (isTP) return allow();
      return deny(
        'Chỉ duy nhất Trưởng phòng có thẩm quyền chỉ định hoặc thay đổi Tổ trưởng (nghiêm cấm đổi cơ cấu tổ chức kể cả khi được ủy quyền).',
        'Điều 5.2, Điều 5.7, Điều 7.1 Quy chế làm việc',
      );

    case 'edit_team':
      if (isTP || del?.assign || hasAssignAnyOverride) return allow();
      if (isLeaderOfTargetTeam) return allow();
      return deny(
        'Chỉ Trưởng phòng hoặc Tổ trưởng phụ trách đúng Tổ công tác này mới được chỉnh sửa thông tin Tổ.',
        'Điều 7.2 Quy chế làm việc',
      );

    case 'assign_in_team':
      if (isTP || del?.assign || hasAssignAnyOverride) return allow();
      if (!ctx.teamId || !isLeaderOfTargetTeam) {
        return deny(
          'Bạn không phải Tổ trưởng của Tổ công tác này nên không có quyền giao việc trong Tổ.',
          'Điều 7.2 Quy chế làm việc',
        );
      }
      if (
        ctx.targetAssigneeId &&
        ctx.teamMemberIds &&
        !ctx.teamMemberIds.includes(ctx.targetAssigneeId)
      ) {
        return deny(
          'Tổ trưởng chỉ được phân công công việc cho thành viên thuộc Tổ công tác do mình phụ trách.',
          'Điều 7.2 Quy chế làm việc',
        );
      }
      return allow();

    case 'self_create_task':
      if (isTP || isPP || role === 'CV' || explicitOverride === true) {
        if (ctx.targetAssigneeId && ctx.targetAssigneeId !== actor.id) {
          return deny(
            'Khi tự thêm nhiệm vụ phát sinh, người chủ trì bắt buộc là chính bạn.',
            'Điều 9.3 Quy chế làm việc',
          );
        }
        return allow();
      }
      return deny('Tài khoản không có quyền tự tạo nhiệm vụ.', 'Điều 9.3 Quy chế làm việc');

    case 'edit_task_execution':
      if (isTP || del?.assign || hasAssignAnyOverride) return allow();
      if (isOwner) return allow();
      if (isLeaderOfTargetTeam) return allow();
      return deny(
        'Chỉ người chủ trì nhiệm vụ, Tổ trưởng phụ trách Tổ hoặc Trưởng phòng mới được cập nhật tiến độ, checklist và trạng thái xử lý.',
        'Điều 8.1, Điều 8.2 Quy chế làm việc',
      );

    case 'report_complete':
      if (isOwner) return allow();
      return deny(
        'Chỉ người chủ trì nhiệm vụ mới có quyền lập báo cáo hoàn thành (người phối hợp không được báo cáo thay).',
        'Điều 8.1, Điều 11.1 Quy chế làm việc',
      );

    case 'give_coord_opinion':
      if (isTP || isPP) return allow();
      if (isLeaderOfTargetTeam) return allow();
      return deny(
        'Chỉ Lãnh đạo Phòng hoặc Tổ trưởng phụ trách Tổ mới có quyền ghi ý kiến phối hợp/kiểm soát 24h.',
        'Điều 6.2, Điều 7.3, Điều 10.3 Quy chế làm việc',
      );

    case 'approve_tt':
      if (!ctx.teamId || !isLeaderOfTargetTeam) {
        return deny(
          'Chỉ Tổ trưởng phụ trách đúng Tổ công tác này mới được xác nhận hoặc trả lại cấp Tổ trưởng.',
          'Điều 7.4, Điều 11.2 Quy chế làm việc',
        );
      }
      if (isTP) {
        return deny(
          'Tổ do Trưởng phòng trực tiếp làm Tổ trưởng bỏ qua bước duyệt Tổ trưởng và chuyển thẳng duyệt Trưởng phòng.',
          'Điều 11.3 Quy chế làm việc',
        );
      }
      return allow();

    case 'approve_tp':
      if (isTP || del?.approve) return allow();
      return deny(
        'Chỉ Trưởng phòng hoặc Phó Trưởng phòng được ủy quyền duyệt hoàn thành mới có quyền xác nhận đóng việc và đánh giá chất lượng.',
        'Điều 5.4, Điều 5.7, Điều 12.3 Quy chế làm việc',
      );

    case 'cancel_task':
      if (isTP) return allow();
      return deny(
        'Chỉ duy nhất Trưởng phòng có thẩm quyền hủy nhiệm vụ (mã NV không được tái sử dụng).',
        'Điều 5.4 Quy chế làm việc',
      );

    case 'edit_own_schedule':
      if (isTP || isPP || role === 'CV') return allow();
      return deny('Tài khoản không thuộc đối tượng đăng ký lịch công tác Phòng.', 'Điều 13.1 Quy chế làm việc');

    case 'approve_schedule':
      if (isTP || del?.schedule) return allow();
      return deny(
        'Chỉ Trưởng phòng hoặc Phó Trưởng phòng được ủy quyền lịch tuần mới có quyền phê duyệt lịch công tác chung.',
        'Điều 13.1, Điều 5.7 Quy chế làm việc',
      );

    case 'edit_mine':
      if (isTP || isPP || role === 'CV') return allow();
      return deny('Không có quyền chỉnh sửa CSDL mỏ.', 'Điều 14.2 Quy chế làm việc');

    case 'delete_mine':
    case 'undo_mine':
      if (isTP) return allow();
      return deny(
        'Chỉ duy nhất Trưởng phòng có quyền xóa hoặc hoàn tác dữ liệu mỏ khoáng sản.',
        'Điều 14.2 Quy chế làm việc',
      );

    case 'manage_delegation':
      if (isTP) return allow();
      return deny(
        'Chỉ duy nhất Trưởng phòng được lập hoặc hủy ủy quyền điều hành. Người được ủy quyền tuyệt đối không được ủy quyền tiếp.',
        'Điều 5.7 Quy chế làm việc',
      );

    case 'admin_system':
      if (isTP || isAdmin) return allow();
      return deny(
        'Chỉ Trưởng phòng hoặc Quản trị hệ thống CNTT được truy cập khu vực quản trị tài khoản và cấu hình.',
        'Phụ lục I.1đ Quy chế làm việc',
      );

    case 'give_lds_directive':
      if (isTP || isPP) return allow();
      return deny(
        'Chỉ Lãnh đạo Sở hoặc Lãnh đạo Phòng có quyền ghi ý kiến chỉ đạo.',
        'Điều 15 Quy chế làm việc',
      );

    default:
      return deny('Hành động không được phép.', 'Quy chế làm việc');
  }
}

/**
 * Data visibility scoping for tasks (PRD v2.0 Section 3.1).
 */
export function canViewTask(
  actor: ActorContext,
  task: {
    ownerId: string;
    coOwnerIds: string[];
    watcherIds: string[];
    teamId: string | null;
  },
): boolean {
  if (
    actor.systemRole === 'TP' ||
    actor.systemRole === 'PP' ||
    actor.systemRole === 'LDS' ||
    actor.systemRole === 'ADMIN'
  ) {
    return true;
  }

  // Own tasks (owner or co-owner)
  if (task.ownerId === actor.id || task.coOwnerIds.includes(actor.id)) {
    return true;
  }

  // Tổ trưởng (CV assigned as team leader): sees tasks in led team(s) + watcher tasks
  if (actor.ledTeamIds.length > 0) {
    if (task.teamId && actor.ledTeamIds.includes(task.teamId)) {
      return true;
    }
    if (task.watcherIds.includes(actor.id)) {
      return true;
    }
  }

  return false;
}

/**
 * Data visibility scoping for working groups / teams (PRD v2.0 Section 3.1).
 */
export function canViewTeam(
  actor: ActorContext,
  team: { id: string; leaderId: string; memberIds: string[] },
): boolean {
  if (
    actor.systemRole === 'TP' ||
    actor.systemRole === 'PP' ||
    actor.systemRole === 'LDS' ||
    actor.systemRole === 'ADMIN'
  ) {
    return true;
  }

  return (
    team.leaderId === actor.id ||
    actor.ledTeamIds.includes(team.id) ||
    team.memberIds.includes(actor.id) ||
    actor.memberTeamIds.includes(team.id)
  );
}
