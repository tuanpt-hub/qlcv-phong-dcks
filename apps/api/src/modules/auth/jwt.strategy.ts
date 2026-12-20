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

export interface JwtPayload {
  sub: string;
  username: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey:
        process.env.JWT_SECRET ??
        'change-me-in-production-min-32-chars-qlcv-dcks-2026',
    });
  }

  /**
   * Loads live user state, team leaderships, active delegation, and admin permissionOverrides
   * on every request so role/permission updates take effect immediately without stale JWT claims.
   */
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        ledTeams: {
          where: { isArchived: false },
          select: { id: true },
        },
        teamMemberships: {
          select: { teamId: true },
        },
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
      throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị khóa.');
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
      avatarUrl: user.avatarUrl,
      officialTitle: user.officialTitle,
      areaSummary: user.areaSummary,
      themePref: user.themePref,
      effectiveRole: getEffectiveRole(baseActor),
    };
  }
}
