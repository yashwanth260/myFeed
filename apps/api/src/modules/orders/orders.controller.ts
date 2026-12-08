import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  async getOrders(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query('restaurantId') restaurantId?: string,
    @Query('customerId') customerId?: string,
  ) {
    const effectiveCustomerId = user?.role === 'CUSTOMER' ? user.id : customerId;
    return this.ordersService.findOrders({ restaurantId, customerId: effectiveCustomerId });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createOrder(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() dto: any,
  ) {
    const customerId = user?.id || dto?.customerId || 'usr-cust-01';
    return this.ordersService.createOrder(customerId, dto);
  }

  @Get(':id')
  async getOrder(
    @Param('id') id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.ordersService.getOrderById(id, user?.id || '', user?.role || 'CUSTOMER');
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.ordersService.updateOrderStatus(id, user?.id || 'sys-staff', dto);
  }

  @Post(':id/dispatch')
  @HttpCode(HttpStatus.OK)
  async dispatchOrder(@Param('id') id: string) {
    return this.ordersService.dispatchOrderTiered(id);
  }
}
