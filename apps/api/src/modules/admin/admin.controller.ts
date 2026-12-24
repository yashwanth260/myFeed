import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
import { AdminService } from './admin.service';
import { UpdateRestaurantStatusDto, CreateCouponDto, UpdateCouponDto, RefundOrderDto } from './admin.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';
import { AdminWriteGuard, MasterAdminGuard } from './admin-rbac.guard';
import { AdminTeamStore } from './admin-team.store';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard, AdminWriteGuard)
@Roles(Role.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) { }

  @Get('overview')
  async getOverview() {
    return this.adminService.getOverview();
  }

  @Get('users')
  async getUsers() {
    return this.adminService.getUsers();
  }

  @Patch('users/:id/status')
  async updateUserStatus(
    @Param('id') id: string,
    @Body('status') status: 'ACTIVE' | 'SUSPENDED',
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.updateUserStatus(id, status, admin.id);
  }

  @Get('activities')
  async getActivities() {
    return this.adminService.getActivities();
  }

  @Get('delivery-partners')
  async getDeliveryPartners() {
    return this.adminService.getDeliveryPartners();
  }

  @Get('delivery-partners/:id')
  async getDeliveryPartnerById(@Param('id') id: string) {
    return this.adminService.getDeliveryPartnerById(id);
  }

  @Get('slots-incentives')
  async getSlotsAndIncentives() {
    return this.adminService.getSlotsAndIncentives();
  }

  @Get('store-products')
  async getStoreProducts() {
    return this.adminService.getStoreProducts();
  }

  @Post('store-products')
  async createStoreProduct(
    @Body()
    body: {
      name: string;
      category?: string;
      description?: string;
      price: number;
      pickupHub?: string;
      imageUrl?: string | null;
      inStock?: boolean;
      isVisible?: boolean;
    },
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.createStoreProduct(body, admin.id);
  }

  @Patch('store-products/:id')
  async updateStoreProduct(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      category?: string;
      description?: string;
      price?: number;
      pickupHub?: string;
      imageUrl?: string | null;
      inStock?: boolean;
      isVisible?: boolean;
    },
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.updateStoreProduct(id, body, admin.id);
  }

  @Delete('store-products/:id')
  async deleteStoreProduct(
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.deleteStoreProduct(id, admin.id);
  }

  @Get('banners')
  async getBanners(@Query('app') app?: string) {
    return this.adminService.getAppBanners(app);
  }

  @Post('banners')
  async createBanner(@Body() body: any, @CurrentUser() admin: AuthenticatedUser) {
    return this.adminService.createAppBanner(body, admin.id);
  }

  @Patch('banners/:id')
  async updateBanner(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.updateAppBanner(id, body, admin.id);
  }

  @Delete('banners/:id')
  async deleteBanner(@Param('id') id: string, @CurrentUser() admin: AuthenticatedUser) {
    return this.adminService.deleteAppBanner(id, admin.id);
  }

  @Patch('delivery-partners/:id/status')
  async updateDeliveryPartnerStatus(
    @Param('id') id: string,
    @Body('status') status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED',
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.updateDeliveryPartnerStatus(id, status, admin.id);
  }

  @Get('restaurants')
  async getRestaurants() {
    return this.adminService.getRestaurants();
  }

  @Patch('restaurants/:id/status')
  async updateRestaurantStatus(
    @Param('id') id: string,
    @Body() dto: UpdateRestaurantStatusDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.updateRestaurantStatus(id, dto, admin.id);
  }

  @Get('coupons')
  async getCoupons() {
    return this.adminService.getCoupons();
  }

  @Post('coupons')
  async createCoupon(
    @Body() dto: CreateCouponDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.createCoupon(dto, admin.id);
  }

  @Patch('coupons/:id')
  async updateCoupon(
    @Param('id') id: string,
    @Body() dto: UpdateCouponDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.updateCoupon(id, dto, admin.id);
  }

  @Get('orders')
  async getOrders() {
    return this.adminService.getOrders();
  }

  @Patch('orders/:id/status')
  async forceOrderStatus(
    @Param('id') id: string,
    @Body('status') status: any,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.forceOrderStatus(id, status, admin.id);
  }

  @Post('orders/:id/refund')
  async refundOrder(
    @Param('id') id: string,
    @Body() dto: RefundOrderDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.adminService.refundOrder(id, dto, admin.id);
  }

  // MASTER DEVELOPER ADMIN: Team Management (Managing Team & Document Team)
  @Get('team')
  @UseGuards(MasterAdminGuard)
  getTeamAccounts() {
    return AdminTeamStore.listTeamAccounts();
  }

  @Get('team/history')
  @UseGuards(MasterAdminGuard)
  getTeamLoginHistory() {
    return AdminTeamStore.getLoginHistory();
  }

  @Post('team')
  @UseGuards(MasterAdminGuard)
  createTeamMember(
    @Body()
    body: {
      fullName: string;
      email: string;
      password: string;
      teamRole: 'MANAGING_TEAM' | 'DOCUMENT_TEAM';
      permissions?: string[];
    },
  ) {
    return AdminTeamStore.createTeamMember(body);
  }

  @Patch('team/:id/status')
  @UseGuards(MasterAdminGuard)
  updateTeamStatus(@Param('id') id: string, @Body('isActive') isActive: boolean) {
    return AdminTeamStore.updateTeamStatus(id, Boolean(isActive));
  }

  @Post('team/:id/reset-password')
  @UseGuards(MasterAdminGuard)
  resetTeamPassword(@Param('id') id: string, @Body('password') password: string) {
    return AdminTeamStore.resetTeamPassword(id, password || 'ViewPass@123');
  }

  @Delete('team/:id')
  @UseGuards(MasterAdminGuard)
  revokeTeamAccess(@Param('id') id: string) {
    return AdminTeamStore.revokeTeamAccess(id);
  }
}
