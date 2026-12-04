import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { AdminAuthController } from './admin-auth.controller';
import { AdminService } from './admin.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { envConfig } from '../../config/env.config';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    JwtModule.register({
      secret: envConfig.jwt.secret,
      signOptions: { expiresIn: '12h' },
    }),
  ],
  controllers: [AdminAuthController, AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
