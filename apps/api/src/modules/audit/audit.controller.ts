import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard, RequireAction } from '../../common/guards/rbac.guard';
import { AuditService } from './audit.service';

@ApiTags('Audit (M01)')
@ApiBearerAuth()
@Controller('audit')
@UseGuards(JwtAuthGuard, RbacGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequireAction('admin_system')
  async list(
    @Query('limit') limit?: string,
    @Query('outcome') outcome?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : 100;
    return this.auditService.findRecent(
      Number.isFinite(parsedLimit) ? parsedLimit : 100,
      outcome,
    );
  }
}
