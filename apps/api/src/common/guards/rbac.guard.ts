import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ActionCode, canDo, RbacResourceContext } from '@qlcv/shared';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { AuditService } from '../../modules/audit/audit.service';

export const REQUIRED_ACTION_KEY = 'qlcv_required_action';

export const RequireAction = (action: ActionCode) =>
  SetMetadata(REQUIRED_ACTION_KEY, action);

/**
 * Reusable server-side RBAC assertion helper that enforces PRD v2.0 Section 3.2
 * and writes an immutable DENIED audit log entry on every privilege violation.
 */
export async function assertActionAllowed(params: {
  actor: AuthenticatedUser;
  action: ActionCode;
  ctx?: RbacResourceContext;
  auditService: AuditService;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
}): Promise<void> {
  const decision = canDo(params.actor, params.action, params.ctx);
  if (!decision.allowed) {
    await params.auditService.log({
      actorId: params.actor.id,
      actorRole: params.actor.effectiveRole,
      onBehalfOfTp: Boolean(params.actor.activeDelegation),
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId ?? null,
      outcome: 'DENIED',
      reason: `${decision.reason} (${decision.regulationRef})`,
      ipAddress: params.ipAddress ?? null,
    });

    throw new ForbiddenException({
      statusCode: 403,
      error: 'Forbidden',
      message: decision.reason,
      regulationRef: decision.regulationRef,
      action: params.action,
    });
  }
}

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const action = this.reflector.getAllAndOverride<ActionCode | undefined>(
      REQUIRED_ACTION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!action) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthenticatedUser | undefined;
    if (!user) return false;

    await assertActionAllowed({
      actor: user,
      action,
      auditService: this.auditService,
      resourceType: req.route?.path ?? req.url,
      ipAddress: req.ip,
    });

    return true;
  }
}
