import { Module } from '@nestjs/common';
import { DeliveryController } from './delivery.controller';
import { RidersController } from './riders.controller';
import { DeliveryService } from './delivery.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [DeliveryController, RidersController],
  providers: [DeliveryService],
  exports: [DeliveryService],
})
export class DeliveryModule {}
