import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface AuditEntryInput {
  actorId?: string | null;
  actorRole?: string | null;
  onBehalfOfTp?: boolean;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: 'ALLOWED' | 'DENIED' | 'FAILED';
  reason?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Append-only immutable Audit Service (PRD v2.0 M01).
 * Exposes INSERT and READ only — UPDATE/DELETE are intentionally omitted.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntryInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        actorRole: entry.actorRole ?? null,
        onBehalfOfTp: entry.onBehalfOfTp ?? false,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId ?? null,
        outcome: entry.outcome,
        reason: entry.reason ?? null,
        ipAddress: entry.ipAddress ?? null,
        metadata: (entry.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  }

  async findRecent(limit = 100, outcome?: string) {
    return this.prisma.auditLog.findMany({
      where: outcome ? { outcome } : undefined,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
      include: {
        actor: {
          select: {
            id: true,
            username: true,
            fullName: true,
            officialTitle: true,
            systemRole: true,
          },
        },
      },
    });
  }
}
