import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { toVietnamDateKey } from '@qlcv/shared';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ViewsService } from './views.service';

@ApiTags('Views, Quick Update & Excel Export (M03)')
@ApiBearerAuth()
@Controller('views')
@UseGuards(JwtAuthGuard)
export class ViewsController {
  constructor(private readonly viewsService: ViewsService) {}

  @Get('dashboard')
  async dashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.getDashboard(user);
  }

  @Get('tasks')
  async taskList(
    @CurrentUser() user: AuthenticatedUser,
    @Query('visualState') visualState?: string,
    @Query('ownerId') ownerId?: string,
    @Query('teamId') teamId?: string,
    @Query('type') type?: string,
    @Query('search') search?: string,
  ) {
    return this.viewsService.getTaskList(user, {
      visualState,
      ownerId,
      teamId,
      type,
      search,
    });
  }

  @Get('tasks/export.xlsx')
  async exportExcel(
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
    @Query('visualState') visualState?: string,
    @Query('ownerId') ownerId?: string,
    @Query('teamId') teamId?: string,
    @Query('type') type?: string,
    @Query('search') search?: string,
  ) {
    const buffer = await this.viewsService.exportTasksExcel(user, {
      visualState,
      ownerId,
      teamId,
      type,
      search,
    });
    const filename = `QLCV_Phong_DCKS_${toVietnamDateKey(new Date())}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Get('my-tasks')
  async myTasks(@CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.getMyTasks(user);
  }

  @Get('quick-update')
  async quickUpdateList(@CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.getQuickUpdateList(user);
  }

  @Post('quick-update')
  async submitQuickUpdate(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.viewsService.submitQuickUpdate(user, body, req.ip);
  }
}
