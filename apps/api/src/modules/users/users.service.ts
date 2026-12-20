import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  ACTION_CATALOG,
  ACTION_CODES,
  ActionCode,
  AdminCreateUserSchema,
  AdminResetPasswordSchema,
  AdminUpdateUserSchema,
  validatePasswordStrength,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  decodeDataUriAvatar,
  toAvatarReferenceUrl,
} from '../../common/utils/avatar.util';
import { AuditService } from '../audit/audit.service';

const VALID_ACTIONS = new Set<string>(ACTION_CODES);
const SENSITIVE_ACTIONS = new Set<string>(
  ACTION_CATALOG.filter((a) => a.sensitive).map((a) => a.code),
);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeOverrides(
  raw: Record<string, boolean | null> | undefined,
): Partial<Record<ActionCode, boolean>> {
  const clean: Partial<Record<ActionCode, boolean>> = {};
  if (!raw) return clean;
  for (const [k, v] of Object.entries(raw)) {
    if (VALID_ACTIONS.has(k) && typeof v === 'boolean') {
      clean[k as ActionCode] = v;
    }
  }
  return clean;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getAvatarBinary(
    userId: string,
  ): Promise<{ mimeType: string; buffer: Buffer } | null> {
    if (!UUID_REGEX.test(userId)) return null;
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true, isActive: true },
    });
    if (!row || !row.isActive || !row.avatarUrl) return null;
    return decodeDataUriAvatar(row.avatarUrl);
  }

  async listActiveDirectory() {
    const [users, usersWithAvatar] = await Promise.all([
      this.prisma.user.findMany({
        where: { isActive: true },
        orderBy: [{ systemRole: 'asc' }, { fullName: 'asc' }],
        select: {
          id: true,
          username: true,
          fullName: true,
          email: true,
          phoneZalo: true,
          zaloVerified: true,
          systemRole: true,
          officialTitle: true,
          areaSummary: true,
          updatedAt: true,
          ledTeams: {
            where: { isArchived: false },
            select: { id: true, name: true },
          },
          teamMemberships: { select: { teamId: true } },
        },
      }),
      this.prisma.user.findMany({
        where: { isActive: true, avatarUrl: { not: null } },
        select: { id: true, updatedAt: true },
      }),
    ]);

    const avatarSet = new Set(usersWithAvatar.map((u) => u.id));

    return users.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      phoneZalo: u.phoneZalo,
      avatarUrl: toAvatarReferenceUrl(u.id, avatarSet.has(u.id), u.updatedAt),
      zaloVerified: u.zaloVerified,
      systemRole: u.systemRole,
      officialTitle: u.officialTitle,
      areaSummary: u.areaSummary,
      ledTeamIds: u.ledTeams.map((t) => t.id),
      ledTeamNames: u.ledTeams.map((t) => t.name),
      memberTeamIds: u.teamMemberships.map((m) => m.teamId),
    }));
  }

  async listForAdmin(actor: AuthenticatedUser, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'user_admin',
      ipAddress,
    });

    const [users, teams] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: [{ isActive: 'desc' }, { systemRole: 'asc' }, { fullName: 'asc' }],
        select: {
          id: true,
          username: true,
          fullName: true,
          email: true,
          phoneZalo: true,
          zaloVerified: true,
          systemRole: true,
          officialTitle: true,
          areaSummary: true,
          communesList: true,
          isActive: true,
          failedLoginCount: true,
          lockedUntil: true,
          permissionOverrides: true,
          createdAt: true,
          ledTeams: { where: { isArchived: false }, select: { id: true, name: true } },
          teamMemberships: { select: { teamId: true } },
          _count: { select: { ownedTasks: true } },
        },
      }),
      this.prisma.team.findMany({
        where: { isArchived: false },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, leaderId: true },
      }),
    ]);

    const now = new Date();
    const items = users.map((u) => {
      const overrides = (u.permissionOverrides ?? {}) as Record<string, boolean>;
      return {
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        email: u.email,
        phoneZalo: u.phoneZalo,
        zaloVerified: u.zaloVerified,
        systemRole: u.systemRole,
        officialTitle: u.officialTitle,
        areaSummary: u.areaSummary,
        communesList: u.communesList,
        isActive: u.isActive,
        isLockedOut: Boolean(u.lockedUntil && u.lockedUntil > now),
        lockedUntil: u.lockedUntil,
        failedLoginCount: u.failedLoginCount,
        permissionOverrides: overrides,
        customOverrideCount: Object.keys(overrides).length,
        ledTeamIds: u.ledTeams.map((t) => t.id),
        ledTeamNames: u.ledTeams.map((t) => t.name),
        memberTeamIds: u.teamMemberships.map((m) => m.teamId),
        ownedTaskCount: u._count.ownedTasks,
        createdAt: u.createdAt,
      };
    });

    return {
      items,
      teams,
      summary: {
        total: items.length,
        active: items.filter((i) => i.isActive).length,
        disabled: items.filter((i) => !i.isActive).length,
        withCustomPermissions: items.filter((i) => i.customOverrideCount > 0).length,
      },
    };
  }

  private assertSeparationOfDuties(params: {
    actor: AuthenticatedUser;
    targetRole?: string;
    nextRole?: string;
    overrides?: Partial<Record<ActionCode, boolean>>;
    isSelf?: boolean;
  }) {
    const isTP = params.actor.systemRole === 'TP';

    if (params.isSelf && params.overrides && Object.keys(params.overrides).length > 0) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Không được tự cấp hoặc sửa danh sách phân quyền chi tiết cho chính mình.',
        regulationRef: 'Phụ lục I.1đ Quy chế làm việc',
      });
    }

    if (!isTP) {
      if (params.targetRole === 'TP' || params.nextRole === 'TP') {
        throw new ForbiddenException({
          statusCode: 403,
          message:
            'Quản trị kỹ thuật CNTT không có thẩm quyền tạo, nâng cấp, sửa đổi hoặc khóa tài khoản Trưởng phòng.',
          regulationRef: 'Phụ lục I.1đ & Điều 5 Quy chế làm việc',
        });
      }

      if (params.overrides) {
        const forbiddenSensitive = Object.entries(params.overrides).find(
          ([code, val]) => val === true && SENSITIVE_ACTIONS.has(code),
        );
        if (forbiddenSensitive) {
          throw new ForbiddenException({
            statusCode: 403,
            message: `Chỉ Trưởng phòng mới có thẩm quyền cấp quyền nhạy cảm "${forbiddenSensitive[0]}".`,
            regulationRef: 'Phụ lục I.1đ Quy chế làm việc',
          });
        }
      }
    }
  }

  async createUser(
    actor: AuthenticatedUser,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'user',
      ipAddress,
    });

    const parsed = AdminCreateUserSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin tạo tài khoản không hợp lệ.',
      );
    }

    const input = parsed.data;
    const strength = validatePasswordStrength(input.password);
    if (!strength.valid) {
      throw new BadRequestException(strength.message);
    }

    const cleanOverrides = sanitizeOverrides(input.permissionOverrides);
    this.assertSeparationOfDuties({
      actor,
      nextRole: input.systemRole,
      overrides: cleanOverrides,
    });

    const duplicate = await this.prisma.user.findFirst({
      where: {
        OR: [{ username: input.username }, { email: input.email }],
      },
      select: { username: true, email: true },
    });
    if (duplicate) {
      throw new ConflictException(
        duplicate.username === input.username
          ? `Tên đăng nhập "${input.username}" đã tồn tại.`
          : `Email "${input.email}" đã được sử dụng cho tài khoản khác.`,
      );
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: input.username,
          passwordHash,
          fullName: input.fullName,
          email: input.email,
          phoneZalo: input.phoneZalo ?? null,
          systemRole: input.systemRole,
          officialTitle: input.officialTitle,
          areaSummary: input.areaSummary ?? null,
          communesList: input.communesList ?? null,
          isActive: true,
          permissionOverrides: cleanOverrides as Prisma.InputJsonValue,
        },
      });

      if (input.memberTeamIds.length > 0) {
        const uniqueTeams = Array.from(new Set(input.memberTeamIds));
        await tx.teamMember.createMany({
          data: uniqueTeams.map((teamId) => ({ teamId, userId: user.id })),
          skipDuplicates: true,
        });
      }

      return user;
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'admin.create_user',
      resourceType: 'user',
      resourceId: created.id,
      outcome: 'ALLOWED',
      reason: `Tạo người dùng @${created.username} (${created.fullName}, vai trò ${created.systemRole}, ${Object.keys(cleanOverrides).length} tùy chỉnh quyền)`,
      metadata: {
        systemRole: created.systemRole,
        officialTitle: created.officialTitle,
        permissionOverrides: cleanOverrides,
      },
      ipAddress,
    });

    return {
      id: created.id,
      username: created.username,
      fullName: created.fullName,
      email: created.email,
      systemRole: created.systemRole,
      officialTitle: created.officialTitle,
      isActive: created.isActive,
      permissionOverrides: cleanOverrides,
    };
  }

  async updateUser(
    actor: AuthenticatedUser,
    targetId: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'user',
      resourceId: targetId,
      ipAddress,
    });

    const existing = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { ledTeams: { where: { isArchived: false }, select: { id: true } } },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy tài khoản người dùng.');

    const parsed = AdminUpdateUserSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin cập nhật tài khoản không hợp lệ.',
      );
    }

    const input = parsed.data;
    const nextOverrides =
      input.permissionOverrides !== undefined
        ? sanitizeOverrides(input.permissionOverrides)
        : undefined;

    this.assertSeparationOfDuties({
      actor,
      targetRole: existing.systemRole,
      nextRole: input.systemRole,
      overrides: nextOverrides,
      isSelf: targetId === actor.id,
    });

    // Prevent locking/demoting self out of admin_system
    if (targetId === actor.id) {
      if (input.isActive === false) {
        throw new BadRequestException(
          'Không thể tự khóa tài khoản đang đăng nhập của chính bạn.',
        );
      }
      if (
        input.systemRole &&
        input.systemRole !== 'TP' &&
        input.systemRole !== 'ADMIN'
      ) {
        throw new BadRequestException(
          'Không thể tự hạ vai trò Quản trị/Trưởng phòng của chính tài khoản đang đăng nhập.',
        );
      }
    }

    // Prevent disabling or demoting the last active TP
    if (
      existing.systemRole === 'TP' &&
      (input.isActive === false || (input.systemRole && input.systemRole !== 'TP'))
    ) {
      const activeTpCount = await this.prisma.user.count({
        where: { systemRole: 'TP', isActive: true, NOT: { id: targetId } },
      });
      if (activeTpCount === 0) {
        throw new BadRequestException(
          'Hệ thống phải duy trì ít nhất 01 tài khoản Trưởng phòng đang hoạt động.',
        );
      }
    }

    if (input.email && input.email !== existing.email) {
      const emailTaken = await this.prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (emailTaken && emailTaken.id !== targetId) {
        throw new ConflictException(`Email "${input.email}" đã được sử dụng.`);
      }
    }

    const shouldRevokeSessions = input.isActive === false;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.memberTeamIds !== undefined) {
        // Keep teams where user is still leader so team integrity is preserved
        const mustKeep = existing.ledTeams.map((t) => t.id);
        const synced = Array.from(new Set([...mustKeep, ...input.memberTeamIds]));
        await tx.teamMember.deleteMany({ where: { userId: targetId } });
        if (synced.length > 0) {
          await tx.teamMember.createMany({
            data: synced.map((teamId) => ({ teamId, userId: targetId })),
            skipDuplicates: true,
          });
        }
      }

      // If user is disabled or demoted from PP, revoke any active delegations held by them
      if (
        input.isActive === false ||
        (input.systemRole && input.systemRole !== 'PP')
      ) {
        await tx.delegation.updateMany({
          where: { delegateeId: targetId, status: { in: ['ACTIVE', 'SCHEDULED'] } },
          data: { status: 'REVOKED', revokedAt: new Date() },
        });
      }

      return tx.user.update({
        where: { id: targetId },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phoneZalo !== undefined ? { phoneZalo: input.phoneZalo } : {}),
          ...(input.systemRole !== undefined ? { systemRole: input.systemRole } : {}),
          ...(input.officialTitle !== undefined
            ? { officialTitle: input.officialTitle }
            : {}),
          ...(input.areaSummary !== undefined ? { areaSummary: input.areaSummary } : {}),
          ...(input.communesList !== undefined
            ? { communesList: input.communesList }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(nextOverrides !== undefined
            ? { permissionOverrides: nextOverrides as Prisma.InputJsonValue }
            : {}),
          ...(shouldRevokeSessions ? { tokenVersion: { increment: 1 } } : {}),
        },
        select: {
          id: true,
          username: true,
          fullName: true,
          email: true,
          systemRole: true,
          officialTitle: true,
          isActive: true,
          permissionOverrides: true,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'admin.update_user',
      resourceType: 'user',
      resourceId: targetId,
      outcome: 'ALLOWED',
      reason: `Điều chỉnh tài khoản/phân quyền @${updated.username} (vai trò: ${existing.systemRole} → ${updated.systemRole})`,
      metadata: {
        previousRole: existing.systemRole,
        nextRole: updated.systemRole,
        permissionOverrides: updated.permissionOverrides,
      },
      ipAddress,
    });

    return updated;
  }

  async toggleActive(
    actor: AuthenticatedUser,
    targetId: string,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'user',
      resourceId: targetId,
      ipAddress,
    });

    if (targetId === actor.id) {
      throw new BadRequestException(
        'Không thể tự khóa tài khoản đang đăng nhập của chính bạn.',
      );
    }

    const existing = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!existing) throw new NotFoundException('Không tìm thấy tài khoản.');

    this.assertSeparationOfDuties({
      actor,
      targetRole: existing.systemRole,
    });

    const nextActive = !existing.isActive;
    if (!nextActive && existing.systemRole === 'TP') {
      const otherTp = await this.prisma.user.count({
        where: { systemRole: 'TP', isActive: true, NOT: { id: targetId } },
      });
      if (otherTp === 0) {
        throw new BadRequestException(
          'Không thể khóa tài khoản Trưởng phòng hoạt động duy nhất của hệ thống.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (!nextActive) {
        await tx.delegation.updateMany({
          where: { delegateeId: targetId, status: { in: ['ACTIVE', 'SCHEDULED'] } },
          data: { status: 'REVOKED', revokedAt: new Date() },
        });
      }

      return tx.user.update({
        where: { id: targetId },
        data: {
          isActive: nextActive,
          ...(!nextActive
            ? { tokenVersion: { increment: 1 } }
            : { failedLoginCount: 0, lockedUntil: null }),
        },
        select: { id: true, username: true, fullName: true, isActive: true },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: nextActive ? 'admin.enable_user' : 'admin.disable_user',
      resourceType: 'user',
      resourceId: targetId,
      outcome: 'ALLOWED',
      reason: nextActive
        ? `Kích hoạt lại tài khoản @${updated.username} (${updated.fullName})`
        : `Khóa/vô hiệu hóa tài khoản @${updated.username} (${updated.fullName}) — bảo toàn dữ liệu lịch sử`,
      ipAddress,
    });

    return updated;
  }

  async unlockAccount(
    actor: AuthenticatedUser,
    targetId: string,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'user',
      resourceId: targetId,
      ipAddress,
    });

    const existing = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, systemRole: true },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy tài khoản.');

    const updated = await this.prisma.user.update({
      where: { id: targetId },
      data: { failedLoginCount: 0, lockedUntil: null },
      select: { id: true, username: true, fullName: true },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'admin.unlock_user',
      resourceType: 'user',
      resourceId: targetId,
      outcome: 'ALLOWED',
      reason: `Mở khóa tạm thời do nhập sai mật khẩu cho @${updated.username}`,
      ipAddress,
    });

    return { unlocked: true, user: updated };
  }

  async resetPassword(
    actor: AuthenticatedUser,
    targetId: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'admin_system',
      auditService: this.auditService,
      resourceType: 'user',
      resourceId: targetId,
      ipAddress,
    });

    const existing = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, systemRole: true },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy tài khoản.');

    this.assertSeparationOfDuties({
      actor,
      targetRole: existing.systemRole,
    });

    const parsed = AdminResetPasswordSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Mật khẩu mới không hợp lệ.',
      );
    }

    const strength = validatePasswordStrength(parsed.data.newPassword);
    if (!strength.valid) {
      throw new BadRequestException(strength.message);
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    const updated = await this.prisma.user.update({
      where: { id: targetId },
      data: {
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
        tokenVersion: { increment: 1 },
      },
      select: { id: true, username: true, fullName: true },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'admin.reset_password',
      resourceType: 'user',
      resourceId: targetId,
      outcome: 'ALLOWED',
      reason: `Quản trị viên đặt lại mật khẩu chuẩn TK-03 & thu hồi phiên cũ cho @${updated.username}`,
      ipAddress,
    });

    return { success: true, username: updated.username };
  }
}
