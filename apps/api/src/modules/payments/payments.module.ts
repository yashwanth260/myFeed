import { Module } from '@nestjs/common';
import { PaymentsController, RazorpayCheckoutController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  controllers: [PaymentsController, RazorpayCheckoutController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
