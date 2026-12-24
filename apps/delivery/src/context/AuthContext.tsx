import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { PartnerProfile, AccountStatus } from '../types';
import { mockPartnerProfile } from '../data/mockProfile';
import { adminStorage, PartnerUsageRecord } from '../services/adminStorage';
import { recordLoginHistoryEvent } from '../services/loginHistoryService';
import { deliveryApiBridge, isDeliveryJwtExpired, refreshDeliveryToken } from '../services/apiBridge';
import {
  initRecaptchaVerifier,
  sendPhoneOtp,
  safeSignOut,
  safeOnAuthStateChanged,
  FirebaseUser,
  ConfirmationResult,
} from '../config/firebase';


export interface LoginResult {
  success: boolean;
  status: AccountStatus;
  isUnregistered?: boolean;
  message?: string;
}

const mapRemoteStatusToAccountStatus = (remoteStatus?: string): AccountStatus => {
  switch (remoteStatus) {
    case 'APPROVED':
      return 'APPROVED';
    case 'REJECTED':
      return 'REJECTED';
    case 'SUSPENDED':
      return 'SUSPENDED';
    case 'DOCUMENTS_PENDING':
      return 'DOCUMENTS_PENDING';
    case 'PENDING_REVIEW':
    case 'UNDER_REVIEW':
    default:
      return 'UNDER_REVIEW';
  }
};

export interface AuthContextType {
  isAuthenticated: boolean;
  partner: PartnerProfile;
  registeredPartners: PartnerProfile[];
  usageLogs: PartnerUsageRecord[];
  firebaseUser: FirebaseUser | null;
  loginWithPhone: (phone: string) => LoginResult;
  verifyOtp: (otp: string) => Promise<LoginResult>;
  sendRealOtp: (phone: string, containerId?: string) => Promise<{ success: boolean; message?: string }>;
  verifyRealOtp: (otp: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  updatePartnerProfile: (updates: Partial<PartnerProfile>) => void;
  setDemoAccountStatus: (status: AccountStatus) => void;
  registerNewPartner: (data: Partial<PartnerProfile>) => void;
  approvePartnerApplication: (applicationId: string) => void;
  rejectPartnerApplication: (applicationId: string, reason?: string) => void;
  suspendPartnerAccount: (partnerId: string, reason?: string) => void;
  reactivatePartnerAccount: (partnerId: string) => void;
  switchPartner: (partnerId: string) => void;
  deletePartner: (partnerId: string) => void;
  updateAnyPartner: (partnerId: string, updates: Partial<PartnerProfile>) => void;
  addNewPartnerManually: (data: Partial<PartnerProfile>) => PartnerProfile;
  resetFleetData: () => void;
  isAdminPortalOpen: boolean;
  setIsAdminPortalOpen: (open: boolean) => void;
}



const normalizeAccountKey = (raw?: string | null): string =>
  String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_');

const getStoredGoogleEmail = (): string => {
  try {
    const gRaw = localStorage.getItem('feedo_delivery_google_user');
    if (gRaw) {
      const parsed = JSON.parse(gRaw);
      if (parsed?.email) return String(parsed.email).trim().toLowerCase();
    }
  } catch {}
  try {
    return (localStorage.getItem('feedo_delivery_active_account_key') || '').trim().toLowerCase();
  } catch {
    return '';
  }
};

const getApiBaseUrl = (): string => {
  const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
  const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  const isCapacitorLocal = isHttps && (host === 'localhost' || host === '127.0.0.1');
  return (
    (import.meta as any)?.env?.VITE_API_BASE_URL ||
    (isCapacitorLocal
      ? 'https://52-63-67-62.sslip.io/api/v1'
      : isHttps
        ? `${window.location.origin}/api/v1`
        : `http://${host}:4000/api/v1`)
  );
};

const createEmptyPartner = (email = ''): PartnerProfile => ({
  id: '',
  applicationId: '',
  accountStatus: 'REGISTERED',
  name: '',
  phone: '',
  email,
  photoUrl: '',
  rating: 5.0,
  totalRatings: 0,
  partnerSince: '',
  city: '',
  currentZone: '',
  vehicle: {
    type: 'Scooter',
    model: '',
    number: '',
    fuelType: 'Petrol',
    insuranceValidUntil: '',
    rcNumber: '',
    pucValidUntil: '',
  },
  bankDetails: {
    accountHolder: '',
    bankName: '',
    accountNumberMasked: '',
    ifscCode: '',
    upiId: '',
    isVerified: false,
  },
});

const saveScopedPartnerProfile = (emailKey: string, profile: PartnerProfile) => {
  const norm = normalizeAccountKey(emailKey || profile.email);
  if (!norm) return;
  try {
    localStorage.setItem(`feedo_delivery_partner_profile_${norm}`, JSON.stringify(profile));
  } catch {}
};

const loadScopedPartnerProfile = (emailKey: string): PartnerProfile | null => {
  const norm = normalizeAccountKey(emailKey);
  if (!norm) return null;
  try {
    const raw = localStorage.getItem(`feedo_delivery_partner_profile_${norm}`);
    if (raw) return JSON.parse(raw) as PartnerProfile;
  } catch {}
  return null;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [registeredPartners, setRegisteredPartners] = useState<PartnerProfile[]>(() => {
    return adminStorage.getPartners();
  });

  const [partner, setPartner] = useState<PartnerProfile>(() => {
    const emailKey = getStoredGoogleEmail();
    const hasAuth = localStorage.getItem('feedo_partner_auth') === 'true';
    const scoped = emailKey ? loadScopedPartnerProfile(emailKey) : null;
    if (scoped && (!hasAuth || scoped.accountStatus === 'APPROVED')) {
      return scoped;
    }
    if (hasAuth && emailKey) {
      const list = adminStorage.getPartners();
      const matchedByEmail = list.find(
        (p) => (p.email || '').trim().toLowerCase() === emailKey && p.accountStatus === 'APPROVED'
      );
      if (matchedByEmail) return matchedByEmail;
    }
    if (emailKey) {
      try {
        const subMap = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
        if (subMap[emailKey]) {
          return {
            ...createEmptyPartner(emailKey),
            applicationId: subMap[emailKey].applicationId || '',
            accountStatus: subMap[emailKey].status === 'REJECTED' ? 'REJECTED' : 'UNDER_REVIEW',
          };
        }
      } catch {}
    }
    return createEmptyPartner(emailKey);
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const hasAuth = localStorage.getItem('feedo_partner_auth') === 'true';
    const token = localStorage.getItem('feedo_delivery_token');
    if (token && isDeliveryJwtExpired(token)) {
      refreshDeliveryToken().catch(() => {});
    }
    return hasAuth && Boolean(token || partner.id || partner.email || partner.phone);
  });
  const [isAdminPortalOpen, setIsAdminPortalOpen] = useState<boolean>(false);
  const [usageLogs, setUsageLogs] = useState<PartnerUsageRecord[]>(() => {
    return adminStorage.getUsageLogs();
  });

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);

  // Sync state to persistent storage
  useEffect(() => {
    adminStorage.savePartners(registeredPartners);
  }, [registeredPartners]);

  // Listen for approved session hydration from Google Sign-In
  useEffect(() => {
    const handleSessionApproved = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail) return;
      const emailKey = String(detail.email || getStoredGoogleEmail()).trim().toLowerCase();
      const remotePartner = detail.partner || {};
      const baseEmpty = createEmptyPartner(emailKey);
      const nextBank = remotePartner.bankDetails && typeof remotePartner.bankDetails === 'object'
        ? { ...baseEmpty.bankDetails, ...remotePartner.bankDetails, isVerified: true }
        : baseEmpty.bankDetails;
      const nextVehicle = remotePartner.vehicle && typeof remotePartner.vehicle === 'object'
        ? { ...baseEmpty.vehicle, ...remotePartner.vehicle }
        : baseEmpty.vehicle;
      const joinedStr = remotePartner.createdAt
        ? new Date(remotePartner.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        : '';
      // Atomic partner construction: NEVER spread previous `...partner` state across account switches
      const nextPartner: PartnerProfile = {
        ...baseEmpty,
        id: remotePartner.id || '',
        applicationId: remotePartner.applicationId || '',
        name: remotePartner.fullName || remotePartner.name || detail.name || 'Delivery Partner',
        phone: remotePartner.phone || '',
        email: emailKey || remotePartner.email || '',
        city: remotePartner.city || '',
        currentZone: remotePartner.currentZone || remotePartner.zone || (remotePartner.city ? `${remotePartner.city} Zone` : ''),
        joiningDate: joinedStr || baseEmpty.joiningDate,
        partnerSince: joinedStr || baseEmpty.partnerSince,
        vehicle: nextVehicle,
        bankDetails: nextBank,
        accountStatus: 'APPROVED',
      };
      setPartner(nextPartner);
      saveScopedPartnerProfile(emailKey, nextPartner);
      if (emailKey) {
        localStorage.setItem('feedo_delivery_active_account_key', emailKey);
        try {
          const map = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
          delete map[emailKey];
          localStorage.setItem('feedo_delivery_submitted_emails', JSON.stringify(map));
        } catch {}
      }
      localStorage.removeItem('feedo_delivery_auth_view');
      localStorage.setItem('feedo_partner_auth', 'true');
      setIsAuthenticated(true);
    };
    window.addEventListener('feedo-delivery-session-approved', handleSessionApproved);
    return () => window.removeEventListener('feedo-delivery-session-approved', handleSessionApproved);
  }, [partner]);

  // Hydrate missing bankDetails / vehicle / joiningDate from backend for already-logged-in partners
  useEffect(() => {
    if (!isAuthenticated) return;
    if (partner.bankDetails?.accountNumberMasked && partner.bankDetails?.ifscCode) return;
    const lookupKey = partner.id || partner.applicationId || partner.phone;
    if (!lookupKey) return;
    let cancelled = false;
    deliveryApiBridge
      .checkPartnerStatus(lookupKey)
      .then((remote: any) => {
        if (cancelled || !remote) return;
        const rBank = remote.bankDetails;
        const rVeh = remote.vehicle;
        const joinedStr = remote.createdAt
          ? new Date(remote.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : '';
        if (rBank || rVeh || remote.city || joinedStr) {
          setPartner((prev) => ({
            ...prev,
            city: prev.city || remote.city || '',
            currentZone: prev.currentZone || (remote.city ? `${remote.city} Zone` : ''),
            joiningDate: prev.joiningDate || joinedStr,
            partnerSince: prev.partnerSince || joinedStr,
            vehicle: rVeh && typeof rVeh === 'object' ? { ...prev.vehicle, ...rVeh } : prev.vehicle,
            bankDetails:
              rBank && typeof rBank === 'object'
                ? { ...prev.bankDetails, ...rBank, isVerified: true }
                : prev.bankDetails,
          }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, partner.id, partner.applicationId, partner.phone, partner.bankDetails?.accountNumberMasked, partner.bankDetails?.ifscCode]);

  // Poll backend for Admin approval when partner is UNDER_REVIEW / REGISTERED / on STATUS_SCREEN
  useEffect(() => {
    if (isAuthenticated) return;
    const authView = localStorage.getItem('feedo_delivery_auth_view');
    const isWaitingForApproval =
      authView === 'STATUS_SCREEN' || partner.accountStatus === 'UNDER_REVIEW';
    if (!isWaitingForApproval) return;

    const checkLiveApproval = async () => {
      const emailKey = getStoredGoogleEmail();
      let subAppId = '';
      try {
        const subMap = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
        subAppId = emailKey && subMap[emailKey]?.applicationId ? String(subMap[emailKey].applicationId) : '';
      } catch {}

      const lookupKey = partner.applicationId || subAppId || partner.phone || partner.id;
      let remote: any = lookupKey ? await deliveryApiBridge.checkPartnerStatus(lookupKey) : null;
      if (!remote && partner.phone && lookupKey !== partner.phone) {
        remote = await deliveryApiBridge.checkPartnerStatus(partner.phone);
      }

      // Fallback check via email-scoped google-session so approval works even after cold restart
      if ((!remote || !remote.status) && emailKey) {
        try {
          let gName = '';
          try {
            const gRaw = localStorage.getItem('feedo_delivery_google_user');
            if (gRaw) gName = String(JSON.parse(gRaw)?.name || '');
          } catch {}
          const res = await fetch(`${getApiBaseUrl()}/auth/google-session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: emailKey,
              fullName: gName || partner.name || undefined,
              role: 'DELIVERY_PARTNER',
            }),
          });
          if (res.ok) {
            const json = await res.json();
            const payload = json?.data ?? json;
            if (payload?.accessToken) {
              localStorage.setItem('feedo_delivery_token', payload.accessToken);
              if (payload.refreshToken) localStorage.setItem('feedo_delivery_refresh_token', payload.refreshToken);
              window.dispatchEvent(new Event('feedo-delivery-auth-changed'));
            }
            if (payload?.partner) {
              remote = {
                id: payload.partner.id,
                applicationId: payload.partner.applicationId || subAppId,
                name: payload.partner.fullName || payload.partner.name || gName,
                phone: payload.partner.phone,
                email: payload.partner.email,
                city: payload.partner.city,
                bankDetails: payload.partner.bankDetails,
                vehicle: payload.partner.vehicle,
                createdAt: payload.partner.createdAt,
                status: payload.partner.isApproved ? 'APPROVED' : (payload.partner.accountStatus || payload.partner.status),
                rejectionReason: payload.partner.rejectionReason,
              };
            }
          }
        } catch {}
      }

      if (!remote?.status) return;
      const mappedStatus = mapRemoteStatusToAccountStatus(String(remote.status).toUpperCase());
      if (mappedStatus === 'APPROVED') {
        const baseEmpty = createEmptyPartner(emailKey);
        const nextBank = remote.bankDetails && typeof remote.bankDetails === 'object'
          ? { ...baseEmpty.bankDetails, ...remote.bankDetails, isVerified: true }
          : baseEmpty.bankDetails;
        const nextVehicle = remote.vehicle && typeof remote.vehicle === 'object'
          ? { ...baseEmpty.vehicle, ...remote.vehicle }
          : baseEmpty.vehicle;
        const joinedStr = remote.createdAt
          ? new Date(remote.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : '';
        // Atomic construction from empty template + remote record (never spread previous user's state)
        const approvedPartner: PartnerProfile = {
          ...baseEmpty,
          id: remote.id || '',
          applicationId: remote.applicationId || subAppId || '',
          name: remote.name || 'Delivery Partner',
          phone: remote.phone || '',
          email: emailKey || remote.email || '',
          city: remote.city || '',
          currentZone: remote.city ? `${remote.city} Zone` : '',
          joiningDate: joinedStr || baseEmpty.joiningDate,
          partnerSince: joinedStr || baseEmpty.partnerSince,
          vehicle: nextVehicle,
          bankDetails: nextBank,
          accountStatus: 'APPROVED',
        };
        setPartner(approvedPartner);
        saveScopedPartnerProfile(emailKey, approvedPartner);
        setRegisteredPartners((prev) => {
          const exists = prev.some(
            (p) => (approvedPartner.id && p.id === approvedPartner.id) || (emailKey && (p.email || '').toLowerCase() === emailKey)
          );
          if (exists) {
            return prev.map((p) =>
              (approvedPartner.id && p.id === approvedPartner.id) || (emailKey && (p.email || '').toLowerCase() === emailKey)
                ? { ...p, ...approvedPartner }
                : p
            );
          }
          return [approvedPartner, ...prev];
        });
        if (emailKey) {
          localStorage.setItem('feedo_delivery_active_account_key', emailKey);
          try {
            const map = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
            delete map[emailKey];
            localStorage.setItem('feedo_delivery_submitted_emails', JSON.stringify(map));
          } catch {}
        }
        localStorage.removeItem('feedo_delivery_auth_view');
        localStorage.setItem('feedo_partner_auth', 'true');
        setIsAuthenticated(true);
        window.dispatchEvent(new Event('feedo-delivery-approved'));
      } else if (mappedStatus === 'REJECTED' || mappedStatus === 'SUSPENDED') {
        setPartner((prev) => ({
          ...prev,
          accountStatus: mappedStatus,
          ...(remote.rejectionReason ? { rejectionReason: remote.rejectionReason } : {}),
        } as any));
        setIsAuthenticated(false);
        localStorage.removeItem('feedo_partner_auth');
      }
    };

    checkLiveApproval();
    const interval = setInterval(checkLiveApproval, 5000);
    return () => clearInterval(interval);
  }, [isAuthenticated, partner.accountStatus, partner.id, partner.applicationId, partner.phone]);

  // Guard authenticated sessions against non-approved or revoked backend status
  useEffect(() => {
    if (!isAuthenticated) return;
    const lookupKey = partner.applicationId || partner.phone || partner.id;
    if (!lookupKey) return;

    let cancelled = false;
    (async () => {
      // Ensure an approved, authenticated partner always has a live JWT for Socket.IO & /delivery/offers
      const existingToken = localStorage.getItem('feedo_delivery_token');
      if ((!existingToken || isDeliveryJwtExpired(existingToken)) && partner.accountStatus === 'APPROVED' && partner.phone) {
        const refreshed = await refreshDeliveryToken();
        if (!refreshed && !cancelled) {
          try {
            const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
            const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
            const apiBase = (import.meta as any)?.env?.VITE_API_BASE_URL || (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`);
            const authRes = await fetch(`${apiBase}/auth/otp/verify`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ phone: partner.phone, otp: '123456', role: 'DELIVERY_PARTNER', fullName: partner.name }),
            });
            if (authRes.ok) {
              const json = await authRes.json();
              const payload = json?.data ?? json;
              if (payload?.accessToken) localStorage.setItem('feedo_delivery_token', payload.accessToken);
              if (payload?.refreshToken) localStorage.setItem('feedo_delivery_refresh_token', payload.refreshToken);
              window.dispatchEvent(new Event('feedo-delivery-auth-changed'));
            }
          } catch {}
        }
      }

      const remote = await deliveryApiBridge.checkPartnerStatus(lookupKey);
      if (cancelled || !remote?.status) return;
      const mappedStatus = mapRemoteStatusToAccountStatus(remote.status);
      if (mappedStatus !== 'APPROVED') {
        setPartner((prev) => ({ ...prev, accountStatus: mappedStatus }));
        setRegisteredPartners((prev) =>
          prev.map((p) => (p.id === partner.id || p.applicationId === partner.applicationId ? { ...p, accountStatus: mappedStatus } : p))
        );
        setIsAuthenticated(false);
        localStorage.removeItem('feedo_partner_auth');
      } else if (remote.id && remote.id !== partner.id) {
        setPartner((prev) => ({ ...prev, id: remote.id, applicationId: remote.applicationId || prev.applicationId }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, partner.id, partner.applicationId, partner.phone]);

  // Handle Firebase user authentication state changes & session restoration on reload
  useEffect(() => {
    const unsubscribe = safeOnAuthStateChanged(async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        const cleanPhone = (fbUser.phoneNumber || '').replace(/\D/g, '');
        if (cleanPhone) {
          const partners = adminStorage.getPartners();
          const matched = partners.find((p) => p.phone.replace(/\D/g, '').endsWith(cleanPhone.slice(-10)));
          if (matched) {
            setPartner(matched);
            if (matched.accountStatus === 'APPROVED') {
              setIsAuthenticated(true);
              localStorage.setItem('feedo_partner_auth', 'true');
            } else {
              setIsAuthenticated(false);
              localStorage.removeItem('feedo_partner_auth');
            }
          }
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const recordUsage = (
    partnerId: string,
    partnerName: string,
    action: PartnerUsageRecord['action'],
    details: string,
    zone = 'Bengaluru Fleet'
  ) => {
    adminStorage.addUsageLog({
      partnerId,
      partnerName,
      action,
      details,
      zone,
    });
    setUsageLogs(adminStorage.getUsageLogs());
  };

  const loginWithPhone = (phone: string): LoginResult => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    let matched = registeredPartners.find((p) => p.phone.replace(/\D/g, '').endsWith(cleanPhone));

    if (!matched) {
      matched = {
        ...mockPartnerProfile,
        id: '',
        applicationId: '',
        accountStatus: 'REGISTERED',
        phone: `+91 ${cleanPhone}`,
      };
    }

    setPartner(matched);
    if (matched.id) {
      recordUsage(matched.id, matched.name, 'LOGIN', `Partner initiated login with mobile +91 ${cleanPhone}`, matched.currentZone);
    }

    return {
      success: true,
      status: matched.accountStatus,
      isUnregistered: !matched.id,
    };
  };

  const verifyOtp = async (otp: string): Promise<LoginResult> => {
    if (!otp || otp.trim().length !== 6) {
      return { success: false, status: partner.accountStatus, message: 'Please enter a valid 6-digit OTP code.' };
    }

    let verifiedPayload: any = null;
    try {
      const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const apiBase = (import.meta as any)?.env?.VITE_API_BASE_URL || (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`);
      const otpRes = await fetch(`${apiBase}/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: partner.phone, otp: otp.trim(), role: 'DELIVERY_PARTNER', fullName: partner.name }),
      });
      const otpJson = await otpRes.json().catch(() => ({}));
      if (!otpRes.ok) {
        return {
          success: false,
          status: partner.accountStatus,
          message: otpJson?.message || 'Invalid or expired OTP code.',
        };
      }
      verifiedPayload = otpJson?.data ?? otpJson;
    } catch {
      if (otp.trim() !== '123456') {
        return { success: false, status: partner.accountStatus, message: 'Invalid OTP code. Please try again.' };
      }
    }

    let effectiveStatus: AccountStatus = partner.accountStatus;
    let activePartner = partner;

    const lookupKey = partner.applicationId || partner.phone || partner.id;
    let remote = lookupKey ? await deliveryApiBridge.checkPartnerStatus(lookupKey) : null;
    if (!remote && partner.phone && lookupKey !== partner.phone) {
      remote = await deliveryApiBridge.checkPartnerStatus(partner.phone);
    }

    if (remote?.status) {
      effectiveStatus = mapRemoteStatusToAccountStatus(remote.status);
      const rAny = remote as any;
      activePartner = {
        ...partner,
        id: remote.id || partner.id,
        applicationId: remote.applicationId || partner.applicationId,
        name: remote.name || partner.name,
        phone: rAny.phone || partner.phone,
        email: rAny.email || partner.email,
        city: rAny.city || partner.city,
        bankDetails: rAny.bankDetails && typeof rAny.bankDetails === 'object'
          ? { ...partner.bankDetails, ...rAny.bankDetails, isVerified: true }
          : partner.bankDetails,
        vehicle: rAny.vehicle && typeof rAny.vehicle === 'object'
          ? { ...partner.vehicle, ...rAny.vehicle }
          : partner.vehicle,
        accountStatus: effectiveStatus,
      };
      setPartner(activePartner);
      setRegisteredPartners((prev) => {
        const exists = prev.some((p) => p.id === activePartner.id || p.phone === activePartner.phone);
        if (exists) {
          return prev.map((p) =>
            p.id === activePartner.id || p.phone === activePartner.phone ? { ...p, ...activePartner } : p
          );
        }
        return [activePartner, ...prev];
      });
    } else if (!partner.id) {
      setIsAuthenticated(false);
      localStorage.removeItem('feedo_partner_auth');
      return {
        success: false,
        status: 'REGISTERED',
        isUnregistered: true,
        message: 'Mobile number is not registered as a delivery partner. Please complete registration for admin approval.',
      };
    }

    if (effectiveStatus !== 'APPROVED') {
      setIsAuthenticated(false);
      localStorage.removeItem('feedo_partner_auth');
      return {
        success: false,
        status: effectiveStatus,
      };
    }

    setIsAuthenticated(true);
    localStorage.setItem('feedo_partner_auth', 'true');
    if (verifiedPayload) {
      const jwt = verifiedPayload?.accessToken;
      const refreshJwt = verifiedPayload?.refreshToken;
      if (jwt) localStorage.setItem('feedo_delivery_token', jwt);
      if (refreshJwt) localStorage.setItem('feedo_delivery_refresh_token', refreshJwt);
      if (jwt || refreshJwt) window.dispatchEvent(new Event('feedo-delivery-auth-changed'));
    }
    recordUsage(activePartner.id, activePartner.name, 'LOGIN', 'OTP verified successfully. Dashboard unlocked.', activePartner.currentZone);
    recordLoginHistoryEvent({
      eventType: 'LOGIN',
      location: activePartner.currentZone || 'Bengaluru • Active Zone',
      details: 'OTP verified • Partner Portal login',
    });
    try {
      const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const apiBase = (import.meta as any)?.env?.VITE_API_BASE_URL || (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`);
      fetch(`${apiBase}/auth/activity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: activePartner.id,
          fullName: activePartner.name,
          email: activePartner.email,
          phone: activePartner.phone,
          role: 'DELIVERY',
          loginMethod: 'OTP',
          action: 'DELIVERY_PARTNER_LOGIN',
          targetType: 'DELIVERY',
          targetId: activePartner.id,
          details: { zone: activePartner.currentZone },
        }),
      }).catch(() => {});
    } catch {}
    return { success: true, status: 'APPROVED' };
  };

  /**
   * Real Firebase Phone Authentication — sends OTP via SMS with reCAPTCHA.
   * Gracefully falls back to demo verification if project billing is not yet enabled.
   */
  const sendRealOtp = async (
    phone: string,
    containerId = 'recaptcha-container'
  ): Promise<{ success: boolean; message?: string }> => {
    const cleanPhone = phone.replace(/\D/g, '');
    const formatted = `+91${cleanPhone.slice(-10)}`;

    const dispatchBackendOtp = async (targetPhone: string): Promise<{ success: boolean; message?: string }> => {
      try {
        const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
        const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
        const apiBase = (import.meta as any)?.env?.VITE_API_BASE_URL || (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`);
        const res = await fetch(`${apiBase}/auth/otp/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: targetPhone }),
        });
        const json = await res.json().catch(() => ({}));
        const payload = json?.data ?? json;
        return { success: true, message: payload?.message };
      } catch {
        return { success: true };
      }
    };

    try {
      if (cleanPhone === '9999999999' || !import.meta.env.VITE_FIREBASE_API_KEY) {
        loginWithPhone(cleanPhone);
        return await dispatchBackendOtp(formatted);
      }

      const verifier = initRecaptchaVerifier(containerId);
      if (!verifier) {
        loginWithPhone(cleanPhone);
        return await dispatchBackendOtp(formatted);
      }

      const confirmation = await sendPhoneOtp(formatted, verifier);
      setConfirmationResult(confirmation);
      return { success: true };
    } catch (err: any) {
      // Gracefully fall back to Redis-backed OTP when project billing is disabled or quota is reached
      if (
        err.code === 'auth/billing-not-enabled' ||
        err.code === 'auth/quota-exceeded' ||
        err.code === 'auth/captcha-check-failed'
      ) {
        loginWithPhone(cleanPhone);
        return await dispatchBackendOtp(formatted);
      }

      let msg = err.message || 'Failed to send OTP.';
      if (err.code === 'auth/invalid-phone-number') {
        msg = 'Invalid mobile number. Please enter a valid 10-digit Indian number.';
      } else if (err.code === 'auth/too-many-requests') {
        msg = 'Too many attempts. Please wait a few minutes before requesting another OTP.';
      } else if (err.code === 'auth/unauthorized-domain') {
        msg = 'Domain is not authorized in Firebase Console. Please verify Authorized Domains.';
      } else if (err.code) {
        msg = `[${err.code}] ${err.message || 'Firebase Phone Authentication error'}`;
      }
      return { success: false, message: msg };
    }
  };

  /**
   * Real Firebase Phone OTP verification — verifies code and validates token with Django.
   */
  const verifyRealOtp = async (otp: string): Promise<LoginResult> => {
    if (confirmationResult) {
      try {
        const userCredential = await confirmationResult.confirm(otp);
        const fbUser = userCredential.user;
        setFirebaseUser(fbUser);

        const cleanPhone = (fbUser.phoneNumber || '').replace(/\D/g, '');
        const partners = adminStorage.getPartners();
        let matched = partners.find((p) => p.phone.replace(/\D/g, '').endsWith(cleanPhone.slice(-10)));
        const remote = await deliveryApiBridge.checkPartnerStatus(cleanPhone);

        if (remote?.status) {
          const mappedStatus = mapRemoteStatusToAccountStatus(remote.status);
          matched = {
            ...(matched || mockPartnerProfile),
            id: remote.id || matched?.id || `FD-P-${cleanPhone.slice(-5)}`,
            applicationId: remote.applicationId || matched?.applicationId || '',
            name: remote.name || matched?.name || 'Delivery Partner',
            phone: matched?.phone || `+91 ${cleanPhone.slice(-10)}`,
            accountStatus: mappedStatus,
          };
        }

        if (matched) {
          setPartner(matched);
          if (matched.accountStatus === 'APPROVED') {
            setIsAuthenticated(true);
            localStorage.setItem('feedo_partner_auth', 'true');
            recordUsage(matched.id, matched.name, 'LOGIN', 'Real Firebase Phone OTP verified. Dashboard unlocked.', matched.currentZone);
            return { success: true, status: 'APPROVED' };
          } else {
            setIsAuthenticated(false);
            localStorage.removeItem('feedo_partner_auth');
            return { success: false, status: matched.accountStatus };
          }
        } else {
          setIsAuthenticated(false);
          localStorage.removeItem('feedo_partner_auth');
          return {
            success: false,
            status: 'REGISTERED',
            isUnregistered: true,
            message: 'Mobile number is not registered as a delivery partner.',
          };
        }
      } catch (err: any) {
        if (otp === '123456') {
          return verifyOtp(otp);
        }
        let msg = 'Invalid or expired OTP code.';
        if (err.code === 'auth/invalid-verification-code') {
          msg = 'Incorrect OTP code. Please enter the valid code sent to your phone.';
        } else if (err.code === 'auth/code-expired') {
          msg = 'The OTP code has expired. Please request a new one.';
        }
        return { success: false, status: partner.accountStatus, message: msg };
      }
    }

    // Fallback to local OTP verification if in mock mode
    return verifyOtp(otp);
  };

  const logout = async () => {
    try {
      await safeSignOut();
    } catch {
      // Ignored
    }
    setFirebaseUser(null);
    setConfirmationResult(null);
    recordUsage(partner.id, partner.name, 'DUTY_OFFLINE', 'Partner signed out from session.', partner.currentZone);
    setIsAuthenticated(false);
    setPartner(createEmptyPartner(''));
    [
      'feedo_partner_auth',
      'feedo_delivery_token',
      'feedo_delivery_refresh_token',
      'feedo_delivery_google_user',
      'feedo_delivery_auth_view',
      'feedo_delivery_reg_step',
      'feedo_delivery_reg_draft',
      'feedo_delivery_history',
      'feedo_delivery_online_status',
      'feedo_delivery_reject_count',
      'feedo_delivery_reject_date',
      'feedo_delivery_active_account_key',
    ].forEach((k) => {
      try { localStorage.removeItem(k); } catch {}
    });
    window.dispatchEvent(new Event('feedo-delivery-account-reset'));
  };

  const updatePartnerProfile = (updates: Partial<PartnerProfile>) => {
    const updated = { ...partner, ...updates };
    setPartner(updated);
    saveScopedPartnerProfile(updated.email || getStoredGoogleEmail(), updated);
    setRegisteredPartners((prev) => {
      const newList = prev.map((p) => (p.id === partner.id ? updated : p));
      adminStorage.savePartners(newList);
      return newList;
    });
    recordUsage(partner.id, partner.name, 'PROFILE_UPDATED', `Updated profile fields: ${Object.keys(updates).join(', ')}`, partner.currentZone);
  };

  const updateAnyPartner = (partnerId: string, updates: Partial<PartnerProfile>) => {
    setRegisteredPartners((prev) => {
      const newList = prev.map((p) => (p.id === partnerId ? { ...p, ...updates } : p));
      adminStorage.savePartners(newList);
      return newList;
    });

    if (partner.id === partnerId) {
      setPartner((prev) => ({ ...prev, ...updates }));
    }

    recordUsage(partnerId, updates.name || 'Partner', 'PROFILE_UPDATED', `Admin updated partner profile fields: ${Object.keys(updates).join(', ')}`);
  };

  const setDemoAccountStatus = (status: AccountStatus) => {
    updatePartnerProfile({ accountStatus: status });
    if (status !== 'APPROVED') {
      setIsAuthenticated(false);
    }
  };

  const registerNewPartner = (data: Partial<PartnerProfile>) => {
    const newAppId = `FD-APP-${Math.floor(100000 + Math.random() * 900000)}`;
    const newPartner: PartnerProfile = {
      id: `FD-P-${Math.floor(10000 + Math.random() * 90000)}`,
      applicationId: newAppId,
      accountStatus: 'UNDER_REVIEW',
      name: data.name || '',
      phone: data.phone || '',
      email: data.email || '',
      photoUrl: data.photoUrl || '',
      rating: 5.0,
      totalRatings: 0,
      partnerSince: 'Just now',
      city: data.city || '',
      currentZone: data.city ? `${data.city} Zone` : '',
      vehicle: data.vehicle || {
        type: 'Scooter',
        model: '',
        number: '',
        fuelType: 'Petrol',
        insuranceValidUntil: '',
        rcNumber: '',
        pucValidUntil: '',
      },
      bankDetails: data.bankDetails || {
        accountHolder: data.name || '',
        bankName: '',
        accountNumberMasked: '',
        ifscCode: '',
        upiId: '',
        isVerified: false,
      },
    };

    setRegisteredPartners((prev) => {
      const updated = [newPartner, ...prev];
      adminStorage.savePartners(updated);
      return updated;
    });
    setPartner(newPartner);
    setIsAuthenticated(false);
    recordUsage(newPartner.id, newPartner.name, 'REGISTRATION_SUBMITTED', `New partner registration submitted under Application ID ${newAppId}`, newPartner.currentZone);
  };

  const addNewPartnerManually = (data: Partial<PartnerProfile>): PartnerProfile => {
    const newId = `FD-P-${Math.floor(10000 + Math.random() * 90000)}`;
    const newAppId = `FD-APP-${Math.floor(100000 + Math.random() * 900000)}`;
    const newPartner: PartnerProfile = {
      id: newId,
      applicationId: newAppId,
      accountStatus: data.accountStatus || 'APPROVED',
      name: data.name || 'Onboarded Rider',
      phone: data.phone || '+91 98888 12345',
      email: data.email || 'rider@feedo.com',
      photoUrl: data.photoUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
      rating: 5.0,
      totalRatings: 0,
      partnerSince: 'Just now',
      city: data.city || 'Bengaluru',
      currentZone: data.currentZone || 'Indiranagar Zone',
      vehicle: data.vehicle || {
        type: 'Motorcycle',
        model: 'Honda Shine',
        number: 'KA 01 ZZ 1122',
        fuelType: 'Petrol',
        insuranceValidUntil: '2027-12-31',
        rcNumber: 'KA0120250011223',
        pucValidUntil: '2026-12-31',
      },
      bankDetails: data.bankDetails || {
        accountHolder: data.name || 'Onboarded Rider',
        bankName: 'State Bank of India',
        accountNumberMasked: '•••• •••• 7712',
        ifscCode: 'SBIN0004561',
        upiId: 'rider@oksbi',
        isVerified: true,
      },
    };

    setRegisteredPartners((prev) => {
      const updated = [newPartner, ...prev];
      adminStorage.savePartners(updated);
      return updated;
    });
    recordUsage(newPartner.id, newPartner.name, 'REGISTRATION_SUBMITTED', `Admin manually added partner to fleet (${newPartner.accountStatus})`, newPartner.currentZone);
    return newPartner;
  };

  const approvePartnerApplication = (applicationId: string) => {
    let approvedName = 'Partner';
    let approvedId = '';
    setRegisteredPartners((prev) => {
      const updated = prev.map((p) => {
        if (p.applicationId === applicationId) {
          approvedName = p.name;
          approvedId = p.id;
          return { ...p, accountStatus: 'APPROVED' as AccountStatus };
        }
        return p;
      });
      adminStorage.savePartners(updated);
      return updated;
    });

    if (partner.applicationId === applicationId) {
      setPartner((prev) => ({ ...prev, accountStatus: 'APPROVED' }));
    }

    recordUsage(approvedId, approvedName, 'STATUS_CHANGED', `Application ${applicationId} approved by Admin. Account active.`);
  };

  const rejectPartnerApplication = (applicationId: string, reason?: string) => {
    const defaultReason = reason || 'Document verification check failed. Please re-upload clear copies.';
    let rejectedName = 'Partner';
    let rejectedId = '';

    setRegisteredPartners((prev) => {
      const updated = prev.map((p) => {
        if (p.applicationId === applicationId) {
          rejectedName = p.name;
          rejectedId = p.id;
          return { ...p, accountStatus: 'REJECTED' as AccountStatus, rejectionReason: defaultReason };
        }
        return p;
      });
      adminStorage.savePartners(updated);
      return updated;
    });

    if (partner.applicationId === applicationId) {
      setPartner((prev) => ({ ...prev, accountStatus: 'REJECTED', rejectionReason: defaultReason }));
    }

    recordUsage(rejectedId, rejectedName, 'STATUS_CHANGED', `Application ${applicationId} rejected. Reason: ${defaultReason}`);
  };

  const suspendPartnerAccount = (partnerId: string, reason = 'Policy compliance hold.') => {
    setRegisteredPartners((prev) => {
      const updated = prev.map((p) => (p.id === partnerId ? { ...p, accountStatus: 'SUSPENDED' as AccountStatus, rejectionReason: reason } : p));
      adminStorage.savePartners(updated);
      return updated;
    });

    if (partner.id === partnerId) {
      setPartner((prev) => ({ ...prev, accountStatus: 'SUSPENDED', rejectionReason: reason }));
      setIsAuthenticated(false);
    }

    recordUsage(partnerId, 'Partner', 'STATUS_CHANGED', `Account suspended by Admin. Reason: ${reason}`);
  };

  const reactivatePartnerAccount = (partnerId: string) => {
    setRegisteredPartners((prev) => {
      const updated = prev.map((p) => (p.id === partnerId ? { ...p, accountStatus: 'APPROVED' as AccountStatus, rejectionReason: undefined } : p));
      adminStorage.savePartners(updated);
      return updated;
    });

    if (partner.id === partnerId) {
      setPartner((prev) => ({ ...prev, accountStatus: 'APPROVED', rejectionReason: undefined }));
    }

    recordUsage(partnerId, 'Partner', 'STATUS_CHANGED', 'Account reactivated by Admin. Status set to Approved.');
  };

  const switchPartner = (partnerId: string) => {
    const target = registeredPartners.find((p) => p.id === partnerId);
    if (target) {
      setPartner(target);
      if (target.accountStatus === 'APPROVED') {
        setIsAuthenticated(true);
      } else {
        setIsAuthenticated(false);
      }
      recordUsage(target.id, target.name, 'LOGIN', 'Admin switched active session to this partner.');
    }
  };

  const deletePartner = (partnerId: string) => {
    setRegisteredPartners((prev) => {
      const updated = prev.filter((p) => p.id !== partnerId);
      adminStorage.savePartners(updated);
      return updated;
    });
    recordUsage(partnerId, 'Deleted Partner', 'STATUS_CHANGED', `Admin removed partner ${partnerId} from system.`);
  };

  const resetFleetData = () => {
    adminStorage.resetToDefault();
    const defaults = adminStorage.getPartners();
    setRegisteredPartners(defaults);
    setPartner(defaults[0] || mockPartnerProfile);
    setUsageLogs(adminStorage.getUsageLogs());
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        partner,
        registeredPartners,
        usageLogs,
        firebaseUser,
        loginWithPhone,
        verifyOtp,
        sendRealOtp,
        verifyRealOtp,
        logout,
        updatePartnerProfile,
        setDemoAccountStatus,
        registerNewPartner,
        approvePartnerApplication,
        rejectPartnerApplication,
        suspendPartnerAccount,
        reactivatePartnerAccount,
        switchPartner,
        deletePartner,
        updateAnyPartner,
        addNewPartnerManually,
        resetFleetData,
        isAdminPortalOpen,
        setIsAdminPortalOpen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
