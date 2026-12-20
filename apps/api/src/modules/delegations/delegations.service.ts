import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreateDelegationSchema } from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class DelegationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async syncStatuses() {
    const now = new Date();
    // Expire past ACTIVE delegations
    await this.prisma.delegation.updateMany({
      where: { status: 'ACTIVE', endsAt: { lt: now } },
      data: { status: 'EXPIRED' },
    });
    // Activate due SCHEDULED delegations
    await this.prisma.delegation.updateMany({
      where: {
        status: 'SCHEDULED',
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      data: { status: 'ACTIVE' },
    });
  }

  async list(actor: AuthenticatedUser) {
    if (
      actor.systemRole !== 'TP' &&
      actor.systemRole !== 'PP' &&
      actor.systemRole !== 'LDS' &&
      actor.systemRole !== 'ADMIN'
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Chỉ Lãnh đạo Phòng và Lãnh đạo Sở được xem thông tin ủy quyền điều hành.',
        regulationRef: 'Điều 5.7 Quy chế làm việc',
      });
    }

    await this.syncStatuses();

    const [items, eligibleDeputies] = await Promise.all([
      this.prisma.delegation.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          delegator: { select: { id: true, fullName: true, officialTitle: true } },
          delegatee: {
            select: { id: true, fullName: true, officialTitle: true, areaSummary: true },
          },
        },
      }),
      this.prisma.user.findMany({
        where: { systemRole: 'PP', isActive: true },
        orderBy: { fullName: 'asc' },
        select: { id: true, fullName: true, officialTitle: true, areaSummary: true },
      }),
    ]);

    return {
      items,
      eligibleDeputies,
      canManage: actor.systemRole === 'TP',
    };
  }

  async create(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    // Strictly TP ONLY — even PP_DEL gets 403 Forbidden (anti sub-delegation per Điều 5.7)
    await assertActionAllowed({
      actor,
      action: 'manage_delegation',
      auditService: this.auditService,
      resourceType: 'delegation',
      ipAddress,
    });

    const parsed = CreateDelegationSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin ủy quyền không hợp lệ.',
      );
    }

    const input = parsed.data;
    const now = new Date();
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new BadRequestException('Thời điểm kết thúc ủy quyền phải sau thời điểm bắt đầu.');
    }
    if (endsAt <= now) {
      throw new BadRequestException('Thời điểm kết thúc ủy quyền phải nằm trong tương lai.');
    }

    const hasAnyPerm = Object.values(input.permissions).some(Boolean);
    if (!hasAnyPerm) {
      throw new BadRequestException('Phải chọn ít nhất 01 nhóm quyền được ủy quyền.');
    }

    // Điều 5.7 hard check: delegatee MUST be a Phó Trưởng phòng (systemRole === 'PP')
    const delegatee = await this.prisma.user.findUnique({
      where: { id: input.delegateeId },
      select: { id: true, fullName: true, systemRole: true, isActive: true },
    });
    if (!delegatee || !delegatee.isActive) {
      throw new BadRequestException('Cán bộ nhận ủy quyền không tồn tại.');
    }
    if (delegatee.systemRole !== 'PP') {
      await this.auditService.log({
        actorId: actor.id,
        actorRole: actor.effectiveRole,
        action: 'manage_delegation',
        resourceType: 'delegation',
        resourceId: delegatee.id,
        outcome: 'DENIED',
        reason: 'Vi phạm Điều 5.7: Chỉ được ủy quyền điều hành cho Phó Trưởng phòng.',
        ipAddress,
      });
      throw new BadRequestException(
        'Theo Điều 5.7 Quy chế làm việc, Trưởng phòng chỉ được ủy quyền điều hành cho Phó Trưởng phòng (không được ủy quyền cho Chuyên viên).',
      );
    }

    // Prevent overlapping ACTIVE / SCHEDULED delegations for the same deputy
    const overlapping = await this.prisma.delegation.findFirst({
      where: {
        delegateeId: delegatee.id,
        status: { in: ['ACTIVE', 'SCHEDULED'] },
        revokedAt: null,
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
      select: { id: true },
    });
    if (overlapping) {
      throw new BadRequestException(
        `Phó Trưởng phòng ${delegatee.fullName} đang có ủy quyền còn hiệu lực hoặc đã lên lịch trùng khoảng thời gian này. Vui lòng hủy ủy quyền cũ trước khi tạo mới.`,
      );
    }

    const status = startsAt <= now ? 'ACTIVE' : 'SCHEDULED';

    const created = await this.prisma.delegation.create({
      data: {
        delegatorId: actor.id,
        delegateeId: delegatee.id,
        startsAt,
        endsAt,
        reason: input.reason,
        permissions: input.permissions as Prisma.InputJsonValue,
        status,
      },
      include: {
        delegator: { select: { id: true, fullName: true, officialTitle: true } },
        delegatee: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    await this.prisma.notification.create({
      data: {
        userId: delegatee.id,
        title: 'Bạn được Trưởng phòng ủy quyền điều hành (Điều 5.7)',
        body: `Lý do: ${input.reason}. Hiệu lực đến ${endsAt.toLocaleString('vi-VN')}.`,
        link: '/delegations',
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'manage_delegation',
      resourceType: 'delegation',
      resourceId: created.id,
      outcome: 'ALLOWED',
      reason: `Ủy quyền điều hành cho Phó TP ${delegatee.fullName}: ${input.reason}`,
      metadata: { permissions: input.permissions },
      ipAddress,
    });

    return created;
  }

  async revoke(actor: AuthenticatedUser, id: string, ipAddress?: string) {
    // Strictly TP ONLY
    await assertActionAllowed({
      actor,
      action: 'manage_delegation',
      auditService: this.auditService,
      resourceType: 'delegation',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.delegation.findUnique({
      where: { id },
      include: { delegatee: { select: { id: true, fullName: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy bản ghi ủy quyền.');
    }
    if (existing.status === 'REVOKED' || existing.status === 'EXPIRED') {
      throw new BadRequestException('Ủy quyền này đã kết thúc hoặc đã bị hủy trước đó.');
    }

    const updated = await this.prisma.delegation.update({
      where: { id },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
      },
      include: {
        delegator: { select: { id: true, fullName: true, officialTitle: true } },
        delegatee: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    await this.prisma.notification.create({
      data: {
        userId: existing.delegatee.id,
        title: 'Trưởng phòng đã chấm dứt ủy quyền điều hành trước hạn',
        body: 'Các quyền điều hành thay Trưởng phòng đã được thu hồi ngay lập tức.',
        link: '/delegations',
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'revoke_delegation',
      resourceType: 'delegation',
      resourceId: id,
      outcome: 'ALLOWED',
      reason: `Hủy ủy quyền trước hạn đối với Phó TP ${existing.delegatee.fullName}`,
      ipAddress,
    });

    return updated;
  }
}
