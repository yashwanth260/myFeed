import { Controller, Get, Patch, Body, Query, UseGuards } from '@nestjs/common';
import { BusinessCategory } from '@prisma/client';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';
import { AdminWriteGuard } from '../admin/admin-rbac.guard';

@Controller()
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('settings/public')
  async getPublicSettings() {
    return this.settingsService.getConfig();
  }

  @Get('banners')
  async getPublicBanners(@Query('app') app?: string) {
    return this.settingsService.getPublicBanners(app);
  }

  @Get('settings/delivery-quote')
  async getDeliveryQuote(
    @Query('category') category: BusinessCategory = BusinessCategory.FOOD,
    @Query('distanceKm') distanceKm: string = '0',
    @Query('subtotalPaise') subtotalPaise: string = '0',
  ) {
    const cfg = await this.settingsService.getConfig();
    return this.settingsService.evaluateFreeDelivery(
      cfg,
      category,
      Number(distanceKm) || 0,
      Number(subtotalPaise) || 0,
    );
  }

  @Get('admin/settings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async getAdminSettings() {
    return this.settingsService.getConfig();
  }

  @Patch('admin/settings')
  @UseGuards(JwtAuthGuard, RolesGuard, AdminWriteGuard)
  @Roles(Role.ADMIN)
  async updateAdminSettings(@Body() body: any, @CurrentUser() admin: AuthenticatedUser) {
    return this.settingsService.updateConfig(body, admin.id);
  }
}
