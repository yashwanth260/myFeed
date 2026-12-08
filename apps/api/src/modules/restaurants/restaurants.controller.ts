import { Controller, Get, Post, Patch, Param, Query, Body, UseGuards } from '@nestjs/common';
import { RestaurantsService } from './restaurants.service';
import { AuthService } from '../auth/auth.service';
import { SearchRestaurantsDto } from './dto/search-restaurants.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@Controller('restaurants')
export class RestaurantsController {
  constructor(
    private readonly restaurantsService: RestaurantsService,
    private readonly authService: AuthService,
  ) { }

  @Post('register')
  async register(@Body() dto: any) {
    const restaurant = await this.restaurantsService.register(dto);
    const auth = await this.authService.verifyOtpAndLogin(
      dto.ownerPhone || dto.phone || '+91 98765 43210',
      Role.RESTAURANT_OWNER,
      dto.ownerName || dto.restaurantName,
    );
    return { ...restaurant, accessToken: auth.accessToken, refreshToken: auth.refreshToken };
  }

  @Post('login-event')
  async recordLogin(@Body() dto: any) {
    return this.restaurantsService.recordLoginEvent(dto);
  }

  @Post(':idOrSlug/documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RESTAURANT_OWNER, Role.ADMIN)
  async uploadDocuments(
    @Param('idOrSlug') idOrSlug: string,
    @Body() body: { documents: any[]; restaurantName?: string },
  ) {
    return this.restaurantsService.saveDocuments(idOrSlug, body.documents || [], body.restaurantName);
  }

  @Get()
  async getRestaurants(@Query() query: SearchRestaurantsDto) {
    return this.restaurantsService.findAll(query);
  }

  @Get(':idOrSlug/menu')
  async getRestaurantMenu(@Param('idOrSlug') idOrSlug: string) {
    const items = await this.restaurantsService.fetchMenu(idOrSlug);
    return { items };
  }

  @Post(':idOrSlug/menu')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RESTAURANT_OWNER, Role.ADMIN)
  async addMenuItem(
    @Param('idOrSlug') idOrSlug: string,
    @Body() dto: any,
  ) {
    return this.restaurantsService.addMenuItem(idOrSlug, dto);
  }

  @Patch(':idOrSlug/menu/:itemId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RESTAURANT_OWNER, Role.ADMIN)
  async toggleStock(
    @Param('idOrSlug') idOrSlug: string,
    @Param('itemId') itemId: string,
    @Body('isAvailable') isAvailable: boolean,
  ) {
    return this.restaurantsService.toggleItemStock(idOrSlug, itemId, isAvailable);
  }

  @Get('taken-categories')
  async getTakenCategories(
    @Query('businessCategory') businessCategory?: string,
    @Query('city') city?: string,
    @Query('pincode') pincode?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('excludeRestaurantId') excludeRestaurantId?: string,
  ) {
    return this.restaurantsService.getTakenCategoriesForLocation({
      businessCategory,
      city,
      pincode,
      lat: lat !== undefined && lat !== '' ? Number(lat) : undefined,
      lng: lng !== undefined && lng !== '' ? Number(lng) : undefined,
      excludeRestaurantId,
    });
  }

  @Get('bank-verifications')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async getBankVerifications(@Query('restaurantId') restaurantId?: string) {
    return this.restaurantsService.getBankVerifications(restaurantId);
  }

  @Post('bank-verifications/:id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async approveBankVerification(
    @Param('id') id: string,
    @Body() body: { reviewedBy?: string },
  ) {
    return this.restaurantsService.approveBankVerification(id, body?.reviewedBy);
  }

  @Post('bank-verifications/:id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async rejectBankVerification(
    @Param('id') id: string,
    @Body() body: { reason?: string; reviewedBy?: string },
  ) {
    return this.restaurantsService.rejectBankVerification(id, body?.reason, body?.reviewedBy);
  }

  @Post(':idOrSlug/bank-details')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RESTAURANT_OWNER, Role.ADMIN)
  async submitBankDetails(
    @Param('idOrSlug') idOrSlug: string,
    @Body() body: any,
  ) {
    return this.restaurantsService.submitBankDetails(idOrSlug, body);
  }

  @Get(':idOrSlug')
  async getRestaurant(@Param('idOrSlug') idOrSlug: string) {
    return this.restaurantsService.findBySlugOrId(idOrSlug);
  }
}
