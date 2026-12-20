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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { toVietnamDateKey } from '@qlcv/shared';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { MineFilterParams, MinesService } from './mines.service';

@ApiTags('Mines Database – CSDL Mỏ khoáng sản (M09)')
@ApiBearerAuth()
@Controller('mines')
@UseGuards(JwtAuthGuard)
export class MinesController {
  constructor(private readonly minesService: MinesService) {}

  private extractFilters(query: Record<string, string | undefined>): MineFilterParams {
    return {
      search: query.search,
      mineGroup: query.mineGroup,
      mineralType: query.mineralType,
      recordType: query.recordType,
      oldDistrict: query.oldDistrict,
      commune: query.commune,
      status: query.status,
      grantMethod: query.grantMethod,
      expiryFilter: query.expiryFilter,
      expiringOnly: query.expiringOnly === 'true',
      ownerId: query.ownerId,
    };
  }

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, string | undefined>,
  ) {
    const page = query.page ? Number(query.page) : undefined;
    const pageSize = query.pageSize !== undefined ? Number(query.pageSize) : undefined;
    const includeFacets = query.includeFacets !== 'false';
    return this.minesService.list(user, this.extractFilters(query), {
      page: page && Number.isFinite(page) ? page : undefined,
      pageSize: pageSize !== undefined && Number.isFinite(pageSize) ? pageSize : undefined,
      includeFacets,
    });
  }

  @Get('mineral-types')
  async listMineralTypes() {
    return this.minesService.listMineralTypes();
  }

  @Post('mineral-types')
  async createMineralType(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.minesService.createMineralType(user, body, req.ip);
  }

  @Patch('mineral-types/:id')
  async updateMineralType(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.minesService.updateMineralType(user, id, body, req.ip);
  }

  @Delete('mineral-types/:id')
  async deleteMineralType(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.minesService.deleteMineralType(user, id, req.ip);
  }

  @Post('import-xlsx')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async importExcel(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Query('replaceExisting') replaceExisting?: string,
    @Req() req?: Request,
  ) {
    return this.minesService.importExcelWorkbook(
      user,
      file,
      replaceExisting === 'true',
      req?.ip,
    );
  }

  @Get('export.xlsx')
  async exportExcel(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, string | undefined>,
    @Res() res: Response,
  ) {
    const buffer = await this.minesService.exportExcel(
      user,
      this.extractFilters(query),
    );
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

  @Get(':id')
  async getOne(@Param('id') id: string) {
    return this.minesService.getOne(id);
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
