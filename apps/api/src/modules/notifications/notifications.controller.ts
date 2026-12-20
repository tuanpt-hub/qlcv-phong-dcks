import { timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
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

function isTimingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

@ApiTags('Notifications & Reminder Scheduler (M10)')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /**
   * Vercel Cron endpoint (runs daily at 16:30 Vietnam time / 09:30 UTC).
   * Secured via Authorization: Bearer <CRON_SECRET>.
   */
  @Get('cron-sweep')
  async cronSweep(@Headers('authorization') authHeader?: string) {
    const expected = process.env.CRON_SECRET?.trim();
    if (
      !expected ||
      !authHeader ||
      !isTimingSafeEqual(authHeader, `Bearer ${expected}`)
    ) {
      throw new UnauthorizedException('Invalid Vercel Cron secret.');
    }
    return this.notificationsService.executeReminderSweep();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit ? Number(limit) : 50;
    return this.notificationsService.listForUser(
      user,
      Number.isFinite(parsed) ? parsed : 50,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch(':id/read')
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.notificationsService.markRead(user, id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('read-all')
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllRead(user);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('outbox')
  async listOutbox(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.notificationsService.listOutbox(user, req.ip);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('outbox/status')
  async outboxStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.notificationsService.getOutboxStatus(user, req.ip);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('outbox/dispatch')
  async dispatchOutbox(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { forceNow?: boolean; retryFailed?: boolean } | undefined,
    @Req() req: Request,
  ) {
    return this.notificationsService.triggerDispatchByAdmin(
      user,
      body ?? {},
      req.ip,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('outbox/test-email')
  async sendTestEmail(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { to?: string } | undefined,
    @Req() req: Request,
  ) {
    return this.notificationsService.sendTestEmailByAdmin(
      user,
      body?.to ?? '',
      req.ip,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('run-sweep')
  async runSweep(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.notificationsService.triggerSweepByAdmin(user, req.ip);
  }
}
