import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Users (M01)')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listActiveUsers() {
    const users = await this.prisma.user.findMany({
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
        ledTeams: { select: { id: true, name: true } },
        teamMemberships: { select: { teamId: true } },
      },
    });

    return users.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      phoneZalo: u.phoneZalo,
      zaloVerified: u.zaloVerified,
      systemRole: u.systemRole,
      officialTitle: u.officialTitle,
      areaSummary: u.areaSummary,
      ledTeamIds: u.ledTeams.map((t) => t.id),
      ledTeamNames: u.ledTeams.map((t) => t.name),
      memberTeamIds: u.teamMemberships.map((m) => m.teamId),
    }));
  }
}
