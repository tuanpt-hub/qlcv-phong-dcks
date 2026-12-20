import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { ActorContext, EffectiveRoleBadge } from '@qlcv/shared';

export interface AuthenticatedUser extends ActorContext {
  username: string;
  fullName: string;
  email: string;
  phoneZalo: string | null;
  avatarUrl: string | null;
  officialTitle: string;
  areaSummary: string | null;
  themePref: string;
  effectiveRole: EffectiveRoleBadge;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user as AuthenticatedUser;
  },
);
