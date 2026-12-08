import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { VendorsService } from './vendors.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@Controller('vendors')
export class VendorsController {
  constructor(private readonly vendorsService: VendorsService) {}

  @Get('nearby')
  async getNearbyVendors(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('vertical') vertical?: string,
    @Query('includeClosed') includeClosed?: string,
    @Query('userId') userId?: string,
  ) {
    return this.vendorsService.findNearbyVendors({
      lat: Number(lat),
      lng: Number(lng),
      vertical,
      includeClosed: includeClosed === 'true',
      userId,
    });
  }

  @Post('demand-log')
  @HttpCode(HttpStatus.CREATED)
  async logOutOfRangeDemand(
    @Body()
    body: {
      latitude: number;
      longitude: number;
      vertical?: string;
      reason?: string;
      userId?: string;
    },
  ) {
    return this.vendorsService.logOutOfRangeDemand(body);
  }

  @Get('demand-logs')
  async getDemandLogs(@Query('limit') limit?: string) {
    return this.vendorsService.getDemandLogs(limit ? Number(limit) : 100);
  }

  @Post('check-checkout-distance')
  @HttpCode(HttpStatus.OK)
  async checkCheckoutDistance(
    @Body()
    body: {
      vendorId: string;
      lat: number;
      lng: number;
      subtotalPaise?: number;
    },
  ) {
    return this.vendorsService.checkCheckoutRoadDistance(
      body.vendorId,
      Number(body.lat),
      Number(body.lng),
      Number(body.subtotalPaise || 0),
    );
  }

  @Patch(':id/radius')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.RESTAURANT_OWNER)
  async updateVendorRadius(
    @Param('id') id: string,
    @Body('customRadiusKm') customRadiusKm: number | null,
  ) {
    return this.vendorsService.updateCustomRadius(id, customRadiusKm);
  }
}
