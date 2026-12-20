import {
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications & Reminder Scheduler (M10)')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.listForUser(
      user,
      limit ? Number(limit) : 50,
    );
  }

  @Patch(':id/read')
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.notificationsService.markRead(user, id);
  }

  @Post('read-all')
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllRead(user);
  }

  @Get('outbox')
  async listOutbox(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.notificationsService.listOutbox(user, req.ip);
  }

  @Post('run-sweep')
  async runSweep(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.notificationsService.triggerSweepByAdmin(user, req.ip);
  }
}
