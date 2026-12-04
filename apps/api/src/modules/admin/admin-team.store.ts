import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { ForbiddenException, ConflictException, UnauthorizedException, NotFoundException } from '@nestjs/common';

export type AdminTeamRole = 'MASTER_ADMIN' | 'MANAGING_TEAM' | 'DOCUMENT_TEAM';
export type AdminAccessType = 'EDIT_ADMIN' | 'VIEW_ADMIN';

export interface AdminTeamAccount {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  teamRole: AdminTeamRole;
  adminType: AdminAccessType;
  permissions: string[];
  isActive: boolean;
  isMasterProtected: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface AdminLoginRecord {
  id: string;
  accountId: string;
  email: string;
  teamRole: AdminTeamRole;
  adminType: AdminAccessType;
  status: 'SUCCESS' | 'DENIED';
  note?: string;
  timestamp: string;
}

interface AdminTeamDb {
  accounts: AdminTeamAccount[];
  loginHistory: AdminLoginRecord[];
}

const DATA_FILE = path.resolve(process.cwd(), 'apps/api/data/admin-team.json');

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = (stored || '').split(':');
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function loadDb(): AdminTeamDb {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (Array.isArray(raw?.accounts)) {
        return {
          accounts: raw.accounts,
          loginHistory: Array.isArray(raw.loginHistory) ? raw.loginHistory : [],
        };
      }
    }
  } catch {}

  const initial: AdminTeamDb = {
    accounts: [
      {
        id: 'adm-master-01',
        fullName: 'Master Developer Admin',
        email: 'admin@feedo.dev',
        passwordHash: hashPassword('Password@123'),
        teamRole: 'MASTER_ADMIN',
        adminType: 'EDIT_ADMIN',
        permissions: ['*'],
        isActive: true,
        isMasterProtected: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'adm-view-managing-01',
        fullName: 'Managing Team (View Only)',
        email: 'managing@feedo.dev',
        passwordHash: hashPassword('ViewPass@123'),
        teamRole: 'MANAGING_TEAM',
        adminType: 'VIEW_ADMIN',
        permissions: ['view:overview', 'view:orders', 'view:restaurants', 'view:delivery_partners', 'view:customers', 'view:finance', 'view:reports'],
        isActive: true,
        isMasterProtected: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'adm-view-docs-01',
        fullName: 'Document Team (View Only)',
        email: 'docs@feedo.dev',
        passwordHash: hashPassword('ViewPass@123'),
        teamRole: 'DOCUMENT_TEAM',
        adminType: 'VIEW_ADMIN',
        permissions: ['view:restaurants', 'view:documents', 'view:delivery_partners'],
        isActive: true,
        isMasterProtected: false,
        createdAt: new Date().toISOString(),
      },
    ],
    loginHistory: [],
  };
  saveDb(initial);
  return initial;
}

function saveDb(db: AdminTeamDb) {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch {}
}

export const AdminTeamStore = {
  hasMasterAdmin(): boolean {
    const db = loadDb();
    return db.accounts.some((a) => a.teamRole === 'MASTER_ADMIN');
  },

  registerMaster(fullName: string, email: string, password: string, setupKey?: string) {
    const db = loadDb();
    const normEmail = email.trim().toLowerCase();
    const expectedKey = process.env.MASTER_ADMIN_SETUP_KEY || 'FREEDOM-MASTER-2026';
    const hasMaster = db.accounts.some((a) => a.teamRole === 'MASTER_ADMIN');
    if (hasMaster && setupKey !== expectedKey) {
      throw new ForbiddenException(
        'Master Developer Admin is already provisioned. Valid MASTER_ADMIN_SETUP_KEY is required.',
      );
    }
    if (db.accounts.some((a) => a.email === normEmail)) {
      throw new ConflictException('An admin account with this email already exists.');
    }
    const account: AdminTeamAccount = {
      id: `adm-master-${Date.now()}`,
      fullName: fullName.trim() || 'Master Developer Admin',
      email: normEmail,
      passwordHash: hashPassword(password),
      teamRole: 'MASTER_ADMIN',
      adminType: 'EDIT_ADMIN',
      permissions: ['*'],
      isActive: true,
      isMasterProtected: true,
      createdAt: new Date().toISOString(),
    };
    db.accounts.push(account);
    saveDb(db);
    return {
      id: account.id,
      fullName: account.fullName,
      email: account.email,
      teamRole: account.teamRole,
      adminType: account.adminType,
    };
  },

  authenticate(email: string, password: string, requiredType: AdminAccessType): AdminTeamAccount {
    const db = loadDb();
    const normEmail = email.trim().toLowerCase();
    const account = db.accounts.find((a) => a.email === normEmail);

    const recordAttempt = (status: 'SUCCESS' | 'DENIED', note?: string) => {
      db.loginHistory.unshift({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        accountId: account?.id || 'unknown',
        email: normEmail,
        teamRole: account?.teamRole || (requiredType === 'VIEW_ADMIN' ? 'MANAGING_TEAM' : 'MASTER_ADMIN'),
        adminType: requiredType,
        status,
        note,
        timestamp: new Date().toISOString(),
      });
      if (db.loginHistory.length > 200) db.loginHistory.length = 200;
      saveDb(db);
    };

    if (!account) {
      recordAttempt('DENIED', 'Account not found');
      throw new UnauthorizedException('Invalid admin email or password.');
    }
    if (!account.isActive) {
      recordAttempt('DENIED', 'Account deactivated');
      throw new ForbiddenException('This admin account has been deactivated by Master Admin.');
    }
    if (requiredType === 'EDIT_ADMIN' && account.adminType !== 'EDIT_ADMIN') {
      recordAttempt('DENIED', 'View Admin attempted Edit Admin login');
      throw new ForbiddenException('View Admin accounts cannot access Edit Admin.');
    }
    if (requiredType === 'VIEW_ADMIN' && account.adminType !== 'VIEW_ADMIN') {
      recordAttempt('DENIED', 'Master Admin attempted View Admin login');
      throw new ForbiddenException('Use Edit Admin login for Master Developer accounts.');
    }
    if (!verifyPassword(password, account.passwordHash)) {
      recordAttempt('DENIED', 'Invalid password');
      throw new UnauthorizedException('Invalid admin email or password.');
    }

    account.lastLoginAt = new Date().toISOString();
    recordAttempt('SUCCESS');
    return account;
  },

  listTeamAccounts() {
    const db = loadDb();
    return db.accounts.map(({ passwordHash: _ph, ...safe }) => safe);
  },

  getLoginHistory() {
    const db = loadDb();
    return db.loginHistory;
  },

  createTeamMember(params: {
    fullName: string;
    email: string;
    password: string;
    teamRole: 'MANAGING_TEAM' | 'DOCUMENT_TEAM';
    permissions?: string[];
  }) {
    const db = loadDb();
    const normEmail = params.email.trim().toLowerCase();
    if (db.accounts.some((a) => a.email === normEmail)) {
      throw new ConflictException('Team member email already exists.');
    }
    if (params.teamRole !== 'MANAGING_TEAM' && params.teamRole !== 'DOCUMENT_TEAM') {
      throw new ForbiddenException('Only MANAGING_TEAM or DOCUMENT_TEAM View Admin accounts can be created.');
    }
    const defaultPerms =
      params.teamRole === 'DOCUMENT_TEAM'
        ? ['view:restaurants', 'view:documents', 'view:delivery_partners']
        : ['view:overview', 'view:orders', 'view:restaurants', 'view:delivery_partners', 'view:customers', 'view:finance', 'view:reports'];

    const account: AdminTeamAccount = {
      id: `adm-team-${Date.now()}`,
      fullName: params.fullName.trim(),
      email: normEmail,
      passwordHash: hashPassword(params.password),
      teamRole: params.teamRole,
      adminType: 'VIEW_ADMIN',
      permissions: Array.isArray(params.permissions) && params.permissions.length > 0 ? params.permissions : defaultPerms,
      isActive: true,
      isMasterProtected: false,
      createdAt: new Date().toISOString(),
    };
    db.accounts.push(account);
    saveDb(db);
    const { passwordHash: _ph, ...safe } = account;
    return safe;
  },

  updateTeamStatus(id: string, isActive: boolean) {
    const db = loadDb();
    const target = db.accounts.find((a) => a.id === id);
    if (!target) throw new NotFoundException('Admin team account not found.');
    if (target.isMasterProtected || target.teamRole === 'MASTER_ADMIN') {
      throw new ForbiddenException('Master Developer Admin identity and status cannot be altered.');
    }
    target.isActive = isActive;
    saveDb(db);
    const { passwordHash: _ph, ...safe } = target;
    return safe;
  },

  resetTeamPassword(id: string, newPassword: string) {
    const db = loadDb();
    const target = db.accounts.find((a) => a.id === id);
    if (!target) throw new NotFoundException('Admin team account not found.');
    if (target.isMasterProtected || target.teamRole === 'MASTER_ADMIN') {
      throw new ForbiddenException('Master Developer Admin password cannot be altered via team controls.');
    }
    target.passwordHash = hashPassword(newPassword);
    saveDb(db);
    return { success: true, id: target.id };
  },

  revokeTeamAccess(id: string) {
    const db = loadDb();
    const idx = db.accounts.findIndex((a) => a.id === id);
    if (idx === -1) throw new NotFoundException('Admin team account not found.');
    const target = db.accounts[idx];
    if (target.isMasterProtected || target.teamRole === 'MASTER_ADMIN') {
      throw new ForbiddenException('Master Developer Admin account cannot be revoked.');
    }
    db.accounts.splice(idx, 1);
    saveDb(db);
    return { success: true, id };
  },
};
