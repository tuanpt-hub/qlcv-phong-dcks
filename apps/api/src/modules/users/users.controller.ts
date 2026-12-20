import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import { UsersService } from './users.service';

@ApiTags('Users & Admin Permissions (M01)')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async listActiveUsers() {
    return this.usersService.listActiveDirectory();
  }

  @Get('admin')
  async listForAdmin(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.usersService.listForAdmin(user, req.ip);
  }

  @Post()
  async createUser(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.usersService.createUser(user, body, req.ip);
  }

  @Patch(':id')
  async updateUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.usersService.updateUser(user, id, body, req.ip);
  }

  @Post(':id/toggle-active')
  async toggleActive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.usersService.toggleActive(user, id, req.ip);
  }

  @Post(':id/unlock')
  async unlock(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.usersService.unlockAccount(user, id, req.ip);
  }

  @Post(':id/reset-password')
  async resetPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.usersService.resetPassword(user, id, body, req.ip);
  }
}
