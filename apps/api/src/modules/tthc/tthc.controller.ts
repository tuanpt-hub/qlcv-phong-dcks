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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TthcService } from './tthc.service';

@ApiTags('TTHC Engine & Pause Clock (M07)')
@ApiBearerAuth()
@Controller('tthc')
@UseGuards(JwtAuthGuard)
export class TthcController {
  constructor(private readonly tthcService: TthcService) {}

  @Get('procedures')
  async listProcedures() {
    return this.tthcService.listProceduresAndHolidays();
  }

  @Post('procedures')
  async createProcedure(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.tthcService.createProcedure(user, body, req.ip);
  }

  @Patch('procedures/:id')
  async updateProcedure(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.tthcService.updateProcedure(user, id, body, req.ip);
  }

  @Post('holidays')
  async upsertHoliday(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.tthcService.upsertHoliday(user, body, req.ip);
  }

  @Delete('holidays/:dateKey')
  async deleteHoliday(
    @CurrentUser() user: AuthenticatedUser,
    @Param('dateKey') dateKey: string,
    @Req() req: Request,
  ) {
    return this.tthcService.deleteHoliday(user, dateKey, req.ip);
  }

  @Get('board')
  async getBoard(
    @CurrentUser() user: AuthenticatedUser,
    @Query('procedureId') procedureId?: string,
  ) {
    return this.tthcService.getBoard(user, procedureId);
  }

  @Post('tasks/:id/move-step')
  async moveStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.tthcService.moveStep(user, id, body, req.ip);
  }

  @Post('tasks/:id/pause')
  async pauseTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.tthcService.pauseTask(user, id, body, req.ip);
  }

  @Post('tasks/:id/resume')
  async resumeTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.tthcService.resumeTask(user, id, body, req.ip);
  }
}
