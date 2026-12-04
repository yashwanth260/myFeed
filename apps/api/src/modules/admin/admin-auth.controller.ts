import { Body, Controller, Get, Post } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { envConfig } from '../../config/env.config';
import { AdminTeamStore } from './admin-team.store';

@ApiTags('Admin Auth (View & Edit Admin)')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly jwtService: JwtService) {}

  private signAdminToken(account: {
    id: string;
    email: string;
    fullName: string;
    adminType: 'EDIT_ADMIN' | 'VIEW_ADMIN';
    teamRole: 'MASTER_ADMIN' | 'MANAGING_TEAM' | 'DOCUMENT_TEAM';
    permissions: string[];
  }) {
    const payload = {
      sub: account.id,
      email: account.email,
      role: Role.ADMIN,
      adminType: account.adminType,
      teamRole: account.teamRole,
    };
    const accessToken = this.jwtService.sign(payload, {
      secret: envConfig.jwt.secret,
      expiresIn: '12h',
    });
    return {
      accessToken,
      user: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        role: Role.ADMIN,
        adminType: account.adminType,
        teamRole: account.teamRole,
        permissions: account.permissions,
      },
    };
  }

  @Get('status')
  @ApiOperation({ summary: 'Check whether Master Developer Admin is provisioned' })
  getStatus() {
    return { masterProvisioned: AdminTeamStore.hasMasterAdmin() };
  }

  @Post('register-master')
  @ApiOperation({ summary: 'Protected first-time / setup-key Master Developer Admin registration' })
  registerMaster(
    @Body()
    body: {
      fullName: string;
      email: string;
      password: string;
      setupKey?: string;
    },
  ) {
    const created = AdminTeamStore.registerMaster(
      body.fullName,
      body.email,
      body.password,
      body.setupKey,
    );
    return this.signAdminToken({ ...created, permissions: ['*'] });
  }

  @Post('edit-login')
  @ApiOperation({ summary: 'Edit Admin (Master Developer) login' })
  editLogin(@Body() body: { email: string; password: string }) {
    const account = AdminTeamStore.authenticate(body.email, body.password, 'EDIT_ADMIN');
    return this.signAdminToken(account);
  }

  @Post('view-login')
  @ApiOperation({ summary: 'View Admin (Managing Team & Document Team read-only) login' })
  viewLogin(@Body() body: { email: string; password: string }) {
    const account = AdminTeamStore.authenticate(body.email, body.password, 'VIEW_ADMIN');
    return this.signAdminToken(account);
  }
}
