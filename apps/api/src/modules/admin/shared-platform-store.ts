export interface SharedPlatformUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'CUSTOMER' | 'RESTAURANT' | 'DELIVERY' | 'ADMIN' | string;
  status: 'ACTIVE' | 'SUSPENDED';
  loginMethod?: string;
  loginCount: number;
  lastLoginAt: Date;
  createdAt: Date;
}

export interface SharedActivityLog {
  id: string;
  actorId: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  targetType: 'ORDER' | 'PAYMENT' | 'RESTAURANT' | 'DELIVERY' | 'USER' | string;
  targetId: string;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
  timestamp: Date;
}

export interface SharedDeliveryPartner {
  id: string;
  applicationId: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  photoUrl?: string;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  isOnline: boolean;
  vehicle: {
    type: string;
    model: string;
    number: string;
    fuelType?: string;
    rcNumber?: string;
    insuranceValidUntil?: string;
    pucValidUntil?: string;
  };
  bankDetails?: {
    accountHolder?: string;
    bankName?: string;
    accountNumberMasked?: string;
    ifscCode?: string;
    upiId?: string;
  };
  documents?: Record<string, unknown>;
  createdAt: Date;
  lastLoginAt?: Date;
}

import { loadLocalDb, saveLocalDb } from './local-db';

const dbSnap = loadLocalDb();
export const sharedUsers: SharedPlatformUser[] = dbSnap.users;
export const sharedActivityLogs: SharedActivityLog[] = dbSnap.activities;
export const sharedDeliveryPartners: SharedDeliveryPartner[] = dbSnap.deliveryPartners;

export { saveLocalDb };

export function upsertSharedUser(input: {
  id?: string;
  fullName: string;
  email?: string;
  phone?: string;
  role: string;
  loginMethod?: string;
}): SharedPlatformUser {
  const emailNorm = (input.email || '').trim().toLowerCase();
  const phoneNorm = (input.phone || '').trim();
  const existing = sharedUsers.find(
    (u) =>
      (input.id && u.id === input.id) ||
      (emailNorm && u.email.toLowerCase() === emailNorm) ||
      (phoneNorm && u.phone === phoneNorm && u.role === input.role),
  );

  if (existing) {
    existing.fullName = input.fullName || existing.fullName;
    if (emailNorm) existing.email = emailNorm;
    if (phoneNorm) existing.phone = phoneNorm;
    if (input.loginMethod) existing.loginMethod = input.loginMethod;
    existing.loginCount += 1;
    existing.lastLoginAt = new Date();
    return existing;
  }

  const created: SharedPlatformUser = {
    id: input.id || `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    fullName: input.fullName || 'Feedo User',
    email: emailNorm || `${(phoneNorm || 'user').replace(/\D/g, '')}@feedo.local`,
    phone: phoneNorm || 'N/A',
    role: input.role || 'CUSTOMER',
    status: 'ACTIVE',
    loginMethod: input.loginMethod || 'PASSWORD',
    loginCount: 1,
    lastLoginAt: new Date(),
    createdAt: new Date(),
  };
  sharedUsers.unshift(created);
  return created;
}

export function recordSharedActivity(entry: Omit<SharedActivityLog, 'id' | 'timestamp'>): SharedActivityLog {
  const item: SharedActivityLog = {
    id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ...entry,
    timestamp: new Date(),
  };
  sharedActivityLogs.unshift(item);
  if (sharedActivityLogs.length > 500) {
    sharedActivityLogs.length = 500;
  }
  return item;
}
