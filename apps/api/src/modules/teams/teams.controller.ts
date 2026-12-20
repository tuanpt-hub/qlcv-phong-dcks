import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { canViewTeam } from '@qlcv/shared';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Teams (Scoped M01/M08)')
@ApiBearerAuth()
@Controller('teams')
@UseGuards(JwtAuthGuard)
export class TeamsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listScopedTeams(@CurrentUser() user: AuthenticatedUser) {
    const teams = await this.prisma.team.findMany({
      where: { isArchived: false },
      orderBy: { name: 'asc' },
      include: {
        leader: {
          select: { id: true, fullName: true, officialTitle: true, systemRole: true },
        },
        coordinator: {
          select: { id: true, fullName: true, officialTitle: true },
        },
        members: {
          include: {
            user: {
              select: { id: true, fullName: true, officialTitle: true, systemRole: true },
            },
          },
        },
      },
    });

    // Strict server-side visibility filtering per PRD v2.0 Section 3.1
    return teams
      .filter((t) =>
        canViewTeam(user, {
          id: t.id,
          leaderId: t.leaderId,
          memberIds: t.members.map((m) => m.userId),
        }),
      )
      .map((t) => ({
        id: t.id,
        name: t.name,
        type: t.type,
        description: t.description,
        leaderId: t.leaderId,
        leader: t.leader,
        coordinator: t.coordinator,
        progressPct: t.progressPct,
        memberIds: t.members.map((m) => m.userId),
        members: t.members.map((m) => m.user),
      }));
  }
}
