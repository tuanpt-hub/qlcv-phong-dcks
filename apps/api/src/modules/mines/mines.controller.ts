import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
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
import { MinesService } from './mines.service';

@ApiTags('Mines Database – CSDL Mỏ khoáng sản (M09)')
@ApiBearerAuth()
@Controller('mines')
@UseGuards(JwtAuthGuard)
export class MinesController {
  constructor(private readonly minesService: MinesService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('search') search?: string,
    @Query('expiringOnly') expiringOnly?: string,
  ) {
    return this.minesService.list(user, search, expiringOnly === 'true');
  }

  @Get('export.xlsx')
  async exportExcel(
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const buffer = await this.minesService.exportExcel(user);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="CSDL_Mo_KhoangSan_${toVietnamDateKey(new Date())}.xlsx"`,
    );
    res.send(buffer);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.minesService.create(user, body, req.ip);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.minesService.update(user, id, body, req.ip);
  }

  @Post(':id/undo')
  async undo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.minesService.undoLastChange(user, id, req.ip);
  }

  @Post(':id/create-review-task')
  async createReviewTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.minesService.createReviewTask(user, id, req.ip);
  }

  @Delete(':id')
  async softDelete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.minesService.softDelete(user, id, req.ip);
  }
}
