import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { envConfig } from '../../config/env.config';
import { AppLoggerService } from '../../common/logger/app-logger.service';

@Injectable()
export class PrismaService
  extends PrismaClient<Prisma.PrismaClientOptions, 'query' | 'info' | 'warn' | 'error'>
  implements OnModuleInit, OnModuleDestroy
{
  private readonly pgPool: Pool;

  constructor(private readonly logger: AppLoggerService) {
    const url = new URL(envConfig.databaseUrl);
    const isRemoteHost = !url.hostname.includes('localhost') && !url.hostname.includes('127.0.0.1');
    const useSsl = envConfig.databaseUrl.includes('sslmode=require') || isRemoteHost;
    url.searchParams.delete('sslmode');
    url.searchParams.set('connection_limit', envConfig.databasePool.connectionLimit.toString());
    url.searchParams.set('pool_timeout', envConfig.databasePool.poolTimeout.toString());

    const pool = new Pool({
      connectionString: url.toString(),
      max: Math.min(envConfig.databasePool.connectionLimit, 50),
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      keepAlive: true,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    });

    // Prevent unhandled 'error' events from idle Supabase pooler clients from crashing the API
    pool.on('error', (err) => {
      this.logger?.warn(`PostgreSQL pool idle client notice: ${err?.message || err}`, 'PrismaService');
    });

    const adapter = new PrismaPg(pool);

    super({
      adapter,
      log: [
        { emit: 'event', level: 'query' },
        { emit: 'event', level: 'error' },
        { emit: 'event', level: 'info' },
        { emit: 'event', level: 'warn' },
      ],
      errorFormat: envConfig.nodeEnv === 'production' ? 'minimal' : 'pretty',
    });

    this.pgPool = pool;
  }

  private _isDbAvailable: boolean = false;

  get isDbAvailable(): boolean {
    return this._isDbAvailable;
  }

  async onModuleInit() {
    this.logger.log(
      `Initializing PostgreSQL connection pool (Max: ${envConfig.databasePool.connectionLimit}, Timeout: ${envConfig.databasePool.poolTimeout}s)...`,
      'PrismaService',
    );

    // Instrument Query Timing & Slow Query Warning (>200ms threshold)
    (this as any).$on('query', (event: Prisma.QueryEvent) => {
      if (event.duration >= 200) {
        this.logger.warn(
          `[SLOW QUERY] Duration: ${event.duration}ms | Target: ${event.target} | Query: ${event.query}`,
          'PrismaService',
        );
      } else if (envConfig.nodeEnv !== 'production') {
        this.logger.debug(`Query (${event.duration}ms): ${event.query}`, 'PrismaService');
      }
    });

    (this as any).$on('error', (event: Prisma.LogEvent) => {
      this.logger.error(`Database Error: ${event.message}`, undefined, 'PrismaService');
    });

    try {
      const connectPromise = this.$connect().then(() => this.$queryRawUnsafe('SELECT 1'));
      const timeoutMs = envConfig.nodeEnv === 'production' ? 10000 : 4000;
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Connection timed out')), timeoutMs),
      );
      await Promise.race([connectPromise, timeoutPromise]);
      this._isDbAvailable = true;
      this.logger.log('PostgreSQL connection pool established successfully.', 'PrismaService');
    } catch (err: any) {
      this._isDbAvailable = false;
      if (envConfig.nodeEnv === 'production' || process.env.REQUIRE_POSTGRES === 'true') {
        this.logger.error(
          `PostgreSQL connection failed in production mode: ${err.message}. Refusing to start on JSON fallback.`,
          err?.stack,
          'PrismaService',
        );
        throw err;
      }
      this.logger.warn(
        `PostgreSQL is offline: ${err.message}. Enabling zero-latency synchronized in-memory integration mode.`,
        'PrismaService',
      );
    }
  }

  async onModuleDestroy() {
    this.logger.log('Closing PostgreSQL connection pool...', 'PrismaService');
    await this.$disconnect();
    this.logger.log('PostgreSQL connection pool disconnected.', 'PrismaService');
  }

  /**
   * Healthcheck helper used by the readiness probe
   */
  async ping(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
