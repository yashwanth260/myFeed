// src/services/authService.ts
import { isDemoMode } from './config';
import { ApiResponse, createSuccessResponse, createErrorResponse } from './types';
import { getSupabaseClient } from '../utils/supabase';

export interface UserProfile {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: 'OWNER' | 'MANAGER' | 'STAFF' | 'KITCHEN' | 'CASHIER';
}

const getApiBaseUrl = (): string => {
  const viteUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
  if (viteUrl) return viteUrl;
  if (typeof window !== 'undefined' && window.location?.hostname) {
    if (window.location.protocol === 'https:') return `${window.location.origin}/api/v1`;
    return `http://${window.location.hostname}:4000/api/v1`;
  }
  return 'http://localhost:4000/api/v1';
};

export const authService = {
  /**
   * Request OTP for login / registration via Redis-backed backend OtpService
   */
  async sendOtp(phone: string): Promise<ApiResponse<{ message: string; demoCode?: string }>> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        const payload = json?.data ?? json;
        return createSuccessResponse({
          message: payload?.message || 'OTP sent to mobile number',
          demoCode: payload?.debugOtp,
        });
      }
      if (!isDemoMode()) {
        return createErrorResponse('BAD_REQUEST', json?.message || 'Failed to send OTP');
      }
    } catch (err: any) {
      if (!isDemoMode()) {
        return createErrorResponse('NETWORK_ERROR', err?.message || 'Failed to reach OTP service');
      }
    }

    return createSuccessResponse({
      message: 'Demo OTP sent (Code: 123456)',
      demoCode: '123456',
    });
  },

  /**
   * Verify OTP and establish session via Redis-backed backend OtpService
   */
  async verifyOtp(phone: string, token: string): Promise<ApiResponse<{ session: any; user: UserProfile }>> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), otp: token.trim(), role: 'RESTAURANT_OWNER' }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        const payload = json?.data ?? json;
        if (typeof window !== 'undefined') {
          if (payload?.accessToken) window.localStorage.setItem('feedo_restaurant_token', payload.accessToken);
          if (payload?.refreshToken) window.localStorage.setItem('feedo_restaurant_refresh_token', payload.refreshToken);
          if (payload?.accessToken || payload?.refreshToken) {
            window.dispatchEvent(new Event('feedo-restaurant-auth-changed'));
          }
        }
        return createSuccessResponse({
          session: {
            access_token: payload?.accessToken || 'verified-session',
            refresh_token: payload?.refreshToken,
          },
          user: {
            id: payload?.user?.id || 'restaurant-owner-id',
            email: payload?.user?.email || '',
            phone,
            fullName: payload?.user?.fullName || 'Restaurant Partner',
            role: 'OWNER',
          },
        });
      }
      if (!isDemoMode()) {
        return createErrorResponse('UNAUTHORIZED', json?.message || 'Invalid or expired OTP code');
      }
    } catch (err: any) {
      if (!isDemoMode()) {
        return createErrorResponse('NETWORK_ERROR', err?.message || 'Failed to verify OTP');
      }
    }

    if (isDemoMode() && (token === '123456' || token.length === 6)) {
      return createSuccessResponse({
        session: { access_token: 'demo-token-xyz' },
        user: {
          id: 'demo-owner-id',
          email: 'lucky.family.blr@feedopartner.com',
          phone,
          fullName: 'Lakshmi Narayana',
          role: 'OWNER',
        },
      });
    }

    const client = getSupabaseClient();
    if (!client) {
      return createErrorResponse('UNAUTHORIZED', 'Invalid or expired OTP code');
    }

    try {
      const { data, error } = await client.auth.verifyOtp({
        phone: phone.trim(),
        token: token.trim(),
        type: 'sms',
      });

      if (error || !data.user) {
        return createErrorResponse('UNAUTHORIZED', error?.message || 'Invalid or expired OTP code');
      }

      const userProfile: UserProfile = {
        id: data.user.id,
        email: data.user.email || '',
        phone: data.user.phone || phone,
        fullName: (data.user.user_metadata as any)?.full_name || 'Restaurant Partner',
        role: 'OWNER',
      };

      return createSuccessResponse({
        session: data.session,
        user: userProfile,
      });
    } catch (err: any) {
      return createErrorResponse('INTERNAL_ERROR', err.message || 'OTP verification failed');
    }
  },

  /**
   * Retrieve current authenticated user
   */
  async getCurrentUser(): Promise<ApiResponse<UserProfile | null>> {
    if (isDemoMode()) {
      return createSuccessResponse({
        id: 'demo-owner-id',
        email: 'lucky.family.blr@feedopartner.com',
        phone: '+91 98765 43210',
        fullName: 'Lakshmi Narayana',
        role: 'OWNER',
      });
    }

    const client = getSupabaseClient();
    if (!client) {
      return createSuccessResponse(null);
    }

    try {
      const { data: { user }, error } = await client.auth.getUser();
      if (error || !user) {
        return createSuccessResponse(null);
      }

      return createSuccessResponse({
        id: user.id,
        email: user.email || '',
        phone: user.phone || '',
        fullName: (user.user_metadata as any)?.full_name || 'Partner',
        role: 'OWNER',
      });
    } catch (err: any) {
      return createErrorResponse('SESSION_EXPIRED', 'Failed to retrieve session');
    }
  },

  /**
   * Logout user
   */
  async logout(): Promise<ApiResponse<boolean>> {
    if (isDemoMode()) {
      return createSuccessResponse(true);
    }

    const client = getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    return createSuccessResponse(true);
  },
};
