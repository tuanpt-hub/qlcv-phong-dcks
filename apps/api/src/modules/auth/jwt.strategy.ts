import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  ActiveDelegation,
  DelegationPermissions,
  getEffectiveRole,
  PermissionOverrides,
  SystemRole,
} from '@qlcv/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

const DEV_FALLBACK_JWT_SECRET =
  'dev-only-jwt-secret-min-32-chars-qlcv-dcks-2026';

export function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'FATAL: JWT_SECRET environment variable must be set (min 32 chars) in production.',
    );
  }
  return configured || DEV_FALLBACK_JWT_SECRET;
}

export interface JwtPayload {
  sub: string;
  username: string;
  tv?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveJwtSecret(),
    });
  }

  /**
   * Loads lean live user state (without base64 avatarUrl / passwordHash / communesList),
   * verifies tokenVersion for instant session revocation, and automatically honors
   * both ACTIVE and due SCHEDULED delegations (Điều 5.7).
   */
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        phoneZalo: true,
        officialTitle: true,
        areaSummary: true,
        themePref: true,
        systemRole: true,
        isActive: true,
        tokenVersion: true,
        permissionOverrides: true,
        ledTeams: {
          where: { isArchived: false },
          select: { id: true },
        },
        teamMemberships: {
          select: { teamId: true },
        },
        delegationsRecv: {
          where: {
            status: { in: ['ACTIVE', 'SCHEDULED'] },
            revokedAt: null,
            startsAt: { lte: now },
            endsAt: { gte: now },
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị khóa.');
    }

    if (payload.tv !== undefined && payload.tv !== user.tokenVersion) {
      throw new UnauthorizedException(
        'Phiên đăng nhập đã hết hiệu lực do thay đổi mật khẩu hoặc bảo mật. Vui lòng đăng nhập lại.',
      );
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
          permissions: (rawDelegation.permissions ?? {
            assign: false,
            approve: false,
            schedule: false,
            reports: false,
          }) as unknown as DelegationPermissions,
        }
      : null;

    const permissionOverrides = (user.permissionOverrides ??
      {}) as unknown as PermissionOverrides;

    const baseActor = {
      id: user.id,
      systemRole: user.systemRole as SystemRole,
      ledTeamIds: user.ledTeams.map((t) => t.id),
      memberTeamIds: user.teamMemberships.map((m) => m.teamId),
      activeDelegation,
      permissionOverrides,
    };

    return {
      ...baseActor,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      phoneZalo: user.phoneZalo,
      avatarUrl: null,
      officialTitle: user.officialTitle,
      areaSummary: user.areaSummary,
      themePref: user.themePref,
      effectiveRole: getEffectiveRole(baseActor),
    };
  }
}
