import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import {
  ActiveDelegation,
  DelegationPermissions,
  getEffectiveRole,
  LoginSchema,
  SystemRole,
  validatePasswordStrength,
} from '@qlcv/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;
const RESET_COOLDOWN_MINUTES = 30;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async login(rawInput: unknown, ipAddress?: string) {
    const parsed = LoginSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Dữ liệu đăng nhập không hợp lệ.');
    }

    const { username, password } = parsed.data;
    const now = new Date();

    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      include: {
        ledTeams: { where: { isArchived: false }, select: { id: true } },
        teamMemberships: { select: { teamId: true } },
        delegationsRecv: {
          where: {
            status: 'ACTIVE',
            startsAt: { lte: now },
            endsAt: { gte: now },
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!user || !user.isActive) {
      await this.auditService.log({
        action: 'auth.login',
        resourceType: 'user',
        resourceId: username,
        outcome: 'FAILED',
        reason: 'Tài khoản không tồn tại hoặc ngừng hoạt động',
        ipAddress,
      });
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không đúng.');
    }

    // PRD M01: 15-minute lockout after 5 consecutive failed attempts
    if (user.lockedUntil && user.lockedUntil > now) {
      const remainingMin = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
      await this.auditService.log({
        actorId: user.id,
        actorRole: user.systemRole,
        action: 'auth.login',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'DENIED',
        reason: `Tài khoản đang tạm khóa (${remainingMin} phút còn lại)`,
        ipAddress,
      });
      throw new UnauthorizedException(
        `Tài khoản tạm khóa 15 phút do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau ${remainingMin} phút.`,
      );
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      const nextCount = user.failedLoginCount + 1;
      const shouldLock = nextCount >= MAX_FAILED_LOGINS;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: shouldLock ? 0 : nextCount,
          lockedUntil: shouldLock
            ? new Date(now.getTime() + LOCKOUT_MINUTES * 60_000)
            : null,
        },
      });

      await this.auditService.log({
        actorId: user.id,
        actorRole: user.systemRole,
        action: 'auth.login',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'FAILED',
        reason: shouldLock
          ? 'Sai mật khẩu 5 lần — đã khóa tài khoản 15 phút'
          : `Sai mật khẩu (lần ${nextCount}/${MAX_FAILED_LOGINS})`,
        ipAddress,
      });

      if (shouldLock) {
        throw new UnauthorizedException(
          'Bạn đã nhập sai mật khẩu 5 lần liên tiếp. Tài khoản đã bị tạm khóa 15 phút.',
        );
      }

      throw new UnauthorizedException(
        `Tên đăng nhập hoặc mật khẩu không đúng (còn ${MAX_FAILED_LOGINS - nextCount} lần thử trước khi tạm khóa).`,
      );
    }

    // Reset lockout counter on valid login
    if (user.failedLoginCount > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    }

    const rawDelegation =
      user.systemRole === 'PP' ? user.delegationsRecv[0] : undefined;
    const activeDelegation: ActiveDelegation | null = rawDelegation
      ? {
          id: rawDelegation.id,
          delegatorId: rawDelegation.delegatorId,
          delegateeId: rawDelegation.delegateeId,
          startsAt: rawDelegation.startsAt.toISOString(),
          endsAt: rawDelegation.endsAt.toISOString(),
          reason: rawDelegation.reason,
          permissions: (rawDelegation.permissions ?? {}) as unknown as DelegationPermissions,
        }
      : null;

    const actor = {
      id: user.id,
      systemRole: user.systemRole as SystemRole,
      ledTeamIds: user.ledTeams.map((t) => t.id),
      memberTeamIds: user.teamMemberships.map((m) => m.teamId),
      activeDelegation,
      permissionOverrides: (user.permissionOverrides ?? {}) as Record<string, boolean>,
    };

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
    });

    await this.auditService.log({
      actorId: user.id,
      actorRole: getEffectiveRole(actor),
      onBehalfOfTp: Boolean(activeDelegation),
      action: 'auth.login',
      resourceType: 'user',
      resourceId: user.id,
      outcome: 'ALLOWED',
      reason: 'Đăng nhập thành công',
      ipAddress,
    });

    return {
      accessToken,
      expiresIn: process.env.JWT_EXPIRES_IN ?? '30m',
      user: {
        ...actor,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        phoneZalo: user.phoneZalo,
        avatarUrl: user.avatarUrl,
        officialTitle: user.officialTitle,
        areaSummary: user.areaSummary,
        themePref: user.themePref,
        effectiveRole: getEffectiveRole(actor),
      },
    };
  }

  async changePassword(
    actor: AuthenticatedUser,
    currentPassword: string,
    newPassword: string,
    ipAddress?: string,
  ) {
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      throw new BadRequestException(strength.message);
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
    });
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: actor.id },
      data: { passwordHash },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'auth.change_password',
      resourceType: 'user',
      resourceId: actor.id,
      outcome: 'ALLOWED',
      reason: 'Đổi mật khẩu thành công (đạt chuẩn TK-03)',
      ipAddress,
    });

    return { success: true, message: 'Đổi mật khẩu thành công.' };
  }

  async requestPasswordReset(email: string, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user) {
      return {
        success: true,
        message: 'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.',
      };
    }

    const now = new Date();
    if (
      user.lastResetSentAt &&
      now.getTime() - user.lastResetSentAt.getTime() < RESET_COOLDOWN_MINUTES * 60_000
    ) {
      throw new BadRequestException(
        'Mỗi tài khoản chỉ được yêu cầu đặt lại mật khẩu 01 lần trong 30 phút (PRD M01).',
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastResetSentAt: now },
    });

    await this.prisma.outboxMessage.create({
      data: {
        channel: 'EMAIL',
        recipient: user.email,
        subject: '[QLCV Phòng ĐCKS] Yêu cầu đặt lại mật khẩu',
        payload: { userId: user.id, requestedAt: now.toISOString() },
        status: 'PENDING',
      },
    });

    await this.auditService.log({
      actorId: user.id,
      actorRole: user.systemRole,
      action: 'auth.request_reset',
      resourceType: 'user',
      resourceId: user.id,
      outcome: 'ALLOWED',
      reason: 'Đưa email đặt lại mật khẩu vào hàng đợi',
      ipAddress,
    });

    return {
      success: true,
      message: 'Yêu cầu đặt lại mật khẩu đã được ghi nhận vào hàng đợi gửi email công vụ.',
    };
  }

  async updatePreferences(
    actor: AuthenticatedUser,
    body: { themePref?: string; notifPrefs?: Record<string, unknown> },
  ) {
    const themePref =
      body.themePref === 'dark' || body.themePref === 'light'
        ? body.themePref
        : undefined;
    const updated = await this.prisma.user.update({
      where: { id: actor.id },
      data: {
        ...(themePref ? { themePref } : {}),
        ...(body.notifPrefs ? { notifPrefs: body.notifPrefs as object } : {}),
      },
      select: { id: true, themePref: true, notifPrefs: true },
    });
    return updated;
  }

  async updateProfile(
    actor: AuthenticatedUser,
    body: { avatarUrl?: string | null; phoneZalo?: string | null },
    ipAddress?: string,
  ) {
    const data: { avatarUrl?: string | null; phoneZalo?: string | null } = {};

    if (body.avatarUrl !== undefined) {
      if (body.avatarUrl === null || body.avatarUrl === '') {
        data.avatarUrl = null;
      } else if (typeof body.avatarUrl === 'string') {
        const val = body.avatarUrl.trim();
        const isValidDataUri = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(val);
        const isValidHttpUrl = /^https?:\/\/.{4,1000}$/i.test(val);
        if (!isValidDataUri && !isValidHttpUrl) {
          throw new BadRequestException(
            'Định dạng ảnh đại diện không hợp lệ. Vui lòng chọn tệp PNG, JPG, WEBP hoặc GIF.',
          );
        }
        if (val.length > 450_000) {
          throw new BadRequestException(
            'Ảnh đại diện quá lớn (tối đa ~300KB sau nén). Vui lòng chọn ảnh nhỏ hơn.',
          );
        }
        data.avatarUrl = val;
      } else {
        throw new BadRequestException('Giá trị ảnh đại diện không hợp lệ.');
      }
    }

    if (body.phoneZalo !== undefined) {
      const phone = (body.phoneZalo ?? '').trim();
      if (phone.length > 20) {
        throw new BadRequestException('Số điện thoại Zalo tối đa 20 ký tự.');
      }
      data.phoneZalo = phone || null;
    }

    const updated = await this.prisma.user.update({
      where: { id: actor.id },
      data,
      select: { id: true, avatarUrl: true, phoneZalo: true },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'auth.update_profile',
      resourceType: 'user',
      resourceId: actor.id,
      outcome: 'ALLOWED',
      reason:
        body.avatarUrl !== undefined
          ? body.avatarUrl
            ? 'Người dùng tự cập nhật ảnh đại diện'
            : 'Người dùng xóa ảnh đại diện'
          : 'Người dùng cập nhật thông tin liên hệ cá nhân',
      ipAddress,
    });

    return {
      success: true,
      avatarUrl: updated.avatarUrl,
      phoneZalo: updated.phoneZalo,
      message: 'Đã cập nhật hồ sơ cá nhân.',
    };
  }

  async getDemoAccounts() {
    const users = await this.prisma.user.findMany({
      where: { isActive: true },
      orderBy: [{ systemRole: 'asc' }, { fullName: 'asc' }],
      select: {
        username: true,
        fullName: true,
        officialTitle: true,
        systemRole: true,
        areaSummary: true,
        ledTeams: { select: { name: true } },
      },
    });
    return users;
  }
}
