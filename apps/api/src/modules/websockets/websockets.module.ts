import { Global, Module } from '@nestjs/common';
import { OrderLifecycleGateway } from './gateways/order-lifecycle.gateway';
import { TrackingGateway } from './gateways/tracking.gateway';
import { WsJwtGuard } from './guards/ws-jwt.guard';
import { AppLoggerService } from '../../common/logger/app-logger.service';

@Global()
@Module({
  providers: [OrderLifecycleGateway, TrackingGateway, WsJwtGuard, AppLoggerService],
  exports: [OrderLifecycleGateway, TrackingGateway],
})
export class WebSocketsModule {}
