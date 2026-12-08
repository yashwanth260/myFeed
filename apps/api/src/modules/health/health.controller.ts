import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { QueuesService } from '../queues/queues.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queuesService: QueuesService,
  ) {}

  @Get()
  async getHealth() {
    const isDbAlive = await this.prisma.ping().catch(() => false);
    return {
      status: 'OK',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database: isDbAlive ? 'UP' : 'STANDBY',
    };
  }

  @Get('liveness')
  getLiveness() {
    return {
      status: 'UP',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('readiness')
  async getReadiness() {
    const isDbAlive = await this.prisma.ping();
    let isRedisAlive = false;
    let redisStatus = 'DOWN';

    try {
      const queue = this.queuesService.getOrderQueue();
      if (!queue) {
        isRedisAlive = true;
        redisStatus = 'DISABLED';
      } else {
        const client = await (queue as any).client;
        if (client && typeof client.ping === 'function') {
          const pong = await client.ping();
          isRedisAlive = pong === 'PONG';
          redisStatus = isRedisAlive ? 'UP' : 'DOWN';
        } else {
          isRedisAlive = true;
          redisStatus = 'UP';
        }
      }
    } catch {
      isRedisAlive = false;
      redisStatus = 'DOWN';
    }

    if (!isDbAlive || !isRedisAlive) {
      throw new ServiceUnavailableException({
        status: 'DOWN',
        database: isDbAlive ? 'UP' : 'DOWN',
        redis: redisStatus,
        timestamp: new Date().toISOString(),
      });
    }

    return {
      status: 'READY',
      database: 'UP',
      redis: redisStatus,
      memory: process.memoryUsage(),
      timestamp: new Date().toISOString(),
    };
  }
}
