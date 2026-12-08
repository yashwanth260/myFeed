import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { MapsService } from './maps.service';

@ApiTags('Maps & Telemetry')
@Controller('maps')
export class MapsController {
  constructor(private readonly mapsService: MapsService) {}

  @Get('health')
  @ApiOperation({ summary: 'Check in-house Feedo Maps engine status' })
  getHealth() {
    return this.mapsService.getHealth();
  }

  @Get('ip-location')
  @ApiOperation({ summary: 'Fallback IP/service-area location when browser GPS is unavailable' })
  getIpLocation() {
    return this.mapsService.getIpLocationFallback();
  }

  @Get('route')
  @ApiOperation({ summary: 'Get OSRM road route with live traffic-adjusted ETA' })
  getRoute(
    @Query('fromLat') fromLat: string,
    @Query('fromLng') fromLng: string,
    @Query('toLat') toLat: string,
    @Query('toLng') toLng: string,
  ) {
    return this.mapsService.getRoute(
      Number(fromLat) || 12.9784,
      Number(fromLng) || 77.6408,
      Number(toLat) || 12.9716,
      Number(toLng) || 77.5946,
    );
  }

  @Get('geocode')
  @ApiOperation({ summary: 'Search verified drop-off pins and Photon geocoder' })
  geocode(
    @Query('q') q: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    return this.mapsService.geocode(
      q || '',
      lat ? Number(lat) : undefined,
      lng ? Number(lng) : undefined,
    );
  }

  @Post('telemetry')
  @ApiOperation({ summary: 'Ingest rider GPS & speed telemetry for ETA learning' })
  recordTelemetry(
    @Body()
    body: {
      driverId?: string;
      lat: number;
      lng: number;
      speedKmh?: number;
      heading?: number;
    },
  ) {
    return this.mapsService.recordTelemetry({
      driverId: body.driverId || 'usr-delivery-01',
      lat: Number(body.lat) || 12.9716,
      lng: Number(body.lng) || 77.5946,
      speedKmh: typeof body.speedKmh === 'number' ? body.speedKmh : 22,
      heading: body.heading,
    });
  }

  @Post('verify-pin')
  @ApiOperation({ summary: 'Record a verified doorstep drop-off pin for future deliveries' })
  verifyPin(
    @Body() body: { label: string; address: string; lat: number; lng: number },
  ) {
    return this.mapsService.verifyDropPin(
      body.label || 'Delivery Gate',
      body.address || 'Bengaluru',
      Number(body.lat),
      Number(body.lng),
    );
  }
}
