import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CoinsService } from './coins.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { AdminWriteGuard } from '../admin/admin-rbac.guard';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class CoinsController {
  constructor(private readonly coinsService: CoinsService) {}

  @Get('coins/wallet')
  @Roles(Role.CUSTOMER, Role.ADMIN)
  async getMyWallet(@CurrentUser() user: AuthenticatedUser) {
    return this.coinsService.getWallet(user.id);
  }

  @Get('coins/preview')
  @Roles(Role.CUSTOMER, Role.ADMIN)
  async previewRedemption(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subtotal') subtotalRaw: string,
    @Query('coins') coinsRaw?: string,
  ) {
    const subtotal = Number(subtotalRaw || 0);
    const requestedCoins = coinsRaw !== undefined ? Number(coinsRaw) : undefined;
    return this.coinsService.previewRedemption(user.id, subtotal, requestedCoins);
  }

  @Get('admin/coins')
  @Roles(Role.ADMIN)
  async adminGetCoins(@Query('search') search?: string) {
    return this.coinsService.adminListCustomers(search);
  }

  @Post('admin/coins/adjust')
  @UseGuards(AdminWriteGuard)
  @Roles(Role.ADMIN)
  async adminAdjustCoins(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() body: any,
  ) {
    return this.coinsService.adminAdjustCoins(admin.id, body.userId, body.amount, body.reason, body.expiryDays);
  }

  @Get('admin/coins/:userId/batches')
  @Roles(Role.ADMIN)
  async adminGetUserBatches(@Param('userId') userId: string) {
    return this.coinsService.adminGetUserBatches(userId);
  }

  @Patch('admin/coins/batches/:batchId')
  @UseGuards(AdminWriteGuard)
  @Roles(Role.ADMIN)
  async adminUpdateBatch(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('batchId') batchId: string,
    @Body() body: { remaining?: number; expiryDays?: number; expireNow?: boolean },
  ) {
    return this.coinsService.adminUpdateBatch(admin.id, batchId, body);
  }

  @Post('admin/coins/expire-stale')
  @UseGuards(AdminWriteGuard)
  @Roles(Role.ADMIN)
  async adminExpireStale(@CurrentUser() admin: AuthenticatedUser) {
    return this.coinsService.expireStaleBatches(admin.id);
  }
}
