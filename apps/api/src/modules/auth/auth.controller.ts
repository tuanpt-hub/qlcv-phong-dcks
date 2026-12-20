import {
  Body,
  Controller,
  Get,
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
import { AuthService } from './auth.service';

@ApiTags('Auth (M01)')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() body: unknown, @Req() req: Request) {
    return this.authService.login(body, req.ip);
  }

  @Post('request-reset')
  async requestReset(@Body() body: { email: string }, @Req() req: Request) {
    return this.authService.requestPasswordReset(body?.email ?? '', req.ip);
  }

  @Get('demo-accounts')
  async demoAccounts() {
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.SHOW_DEMO_ACCOUNTS !== 'true'
    ) {
      return [];
    }
    return this.authService.getDemoAccounts();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { currentPassword: string; newPassword: string },
    @Req() req: Request,
  ) {
    return this.authService.changePassword(
      user,
      body?.currentPassword ?? '',
      body?.newPassword ?? '',
      req.ip,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('preferences')
  async updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { themePref?: string; notifPrefs?: Record<string, unknown> },
  ) {
    return this.authService.updatePreferences(user, body);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('profile')
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { avatarUrl?: string | null; phoneZalo?: string | null },
    @Req() req: Request,
  ) {
    return this.authService.updateProfile(user, body ?? {}, req.ip);
  }
}
