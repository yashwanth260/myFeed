import { Module } from '@nestjs/common';
import { RestaurantsController } from './restaurants.controller';
import { RestaurantsService } from './restaurants.service';
import { VendorsController } from './vendors.controller';
import { VendorsService } from './vendors.service';
import { AuthModule } from '../auth/auth.module';
import { MapsModule } from '../maps/maps.module';

@Module({
  imports: [AuthModule, MapsModule],
  controllers: [RestaurantsController, VendorsController],
  providers: [RestaurantsService, VendorsService],
  exports: [RestaurantsService, VendorsService],
})
export class RestaurantsModule {}
