import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { EofficeService } from './eoffice.service';

@ApiTags('eOffice 4-Step Importer (M04)')
@ApiBearerAuth()
@Controller('eoffice')
@UseGuards(JwtAuthGuard)
export class EofficeController {
  constructor(private readonly eofficeService: EofficeService) {}

  @Get('sample.xlsx')
  async downloadSample(@Res() res: Response) {
    const buffer = await this.eofficeService.generateSampleWorkbook();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Mau_eOffice_Phong_DCKS.xlsx"',
    );
    res.send(buffer);
  }

  @Get('mappings')
  async listMappings() {
    return this.eofficeService.listMappings();
  }

  @Post('mappings')
  async saveMapping(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.eofficeService.saveMapping(user, body, req.ip);
  }

  @Post('parse')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async parseFile(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request,
  ) {
    return this.eofficeService.parseUploadedFile(user, file, req.ip);
  }

  @Post('preview')
  async preview(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.eofficeService.preview(user, body, req.ip);
  }

  @Post('commit')
  async commit(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.eofficeService.commit(user, body, req.ip);
  }
}
