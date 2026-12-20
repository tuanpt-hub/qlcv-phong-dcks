import {
  Body,
  Controller,
  Get,
  Param,
  Post,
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
import { DelegationsService } from './delegations.service';

@ApiTags('Delegation – Điều 5.7 (M06)')
@ApiBearerAuth()
@Controller('delegations')
@UseGuards(JwtAuthGuard)
export class DelegationsController {
  constructor(private readonly delegationsService: DelegationsService) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    return this.delegationsService.list(user);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.delegationsService.create(user, body, req.ip);
  }

  @Post(':id/revoke')
  async revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.delegationsService.revoke(user, id, req.ip);
  }
}
