/**
 * CraveCart Delivery Partner API Bridge
 * Connects the Feedo Delivery Partner Application with the CraveCart Core Backend (Port 4000).
 * Handles offers, atomic acceptance, fulfillment steps (pickup, out for delivery, drop),
 * GPS tracking, and duty status with safe offline fallbacks.
 */

const getBaseUrl = (): string => {
  const viteUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
  if (viteUrl) return viteUrl;
  const gProcess = (globalThis as any)?.process;
  if (gProcess?.env?.REACT_APP_API_URL) {
    return gProcess.env.REACT_APP_API_URL;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    if (window.location.protocol === 'https:') {
      return '/api/v1';
    }
    const host = window.location.hostname;
    if (host === '10.0.2.2') {
      return 'http://10.0.2.2:4000/api/v1';
    }
    return `http://${host}:4000/api/v1`;
  }
  return 'http://localhost:4000/api/v1';
};

const API_BASE_URL = getBaseUrl();

const getAuthHeaders = (): Record<string, string> => {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_delivery_token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export function isDeliveryJwtExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!payload?.exp) return false;
    return Date.now() >= payload.exp * 1000 - 30_000;
  } catch {
    return false;
  }
}

export async function refreshDeliveryToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refreshToken = window.localStorage.getItem('feedo_delivery_refresh_token');
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      window.localStorage.removeItem('feedo_delivery_token');
      window.localStorage.removeItem('feedo_delivery_refresh_token');
      window.dispatchEvent(new Event('feedo-delivery-auth-changed'));
      return null;
    }
    const json = await res.json();
    const payload = json?.data ?? json;
    if (payload?.accessToken) {
      window.localStorage.setItem('feedo_delivery_token', payload.accessToken);
      if (payload.refreshToken) {
        window.localStorage.setItem('feedo_delivery_refresh_token', payload.refreshToken);
      }
      window.dispatchEvent(new Event('feedo-delivery-auth-changed'));
      return payload.accessToken;
    }
  } catch {}
  return null;
}

async function fetchWithDeliveryAuth(url: string, init: RequestInit = {}): Promise<Response> {
  const cur = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_delivery_token') : null;
  if (cur && isDeliveryJwtExpired(cur)) {
    await refreshDeliveryToken();
  }
  let res = await fetch(url, {
    ...init,
    headers: { ...(init.headers || {}), ...getAuthHeaders() },
  });
  if (res.status === 401) {
    const fresh = await refreshDeliveryToken();
    if (fresh) {
      res = await fetch(url, {
        ...init,
        headers: { ...(init.headers || {}), Authorization: `Bearer ${fresh}` },
      });
    }
  }
  return res;
}

export const deliveryApiBridge = {
  /**
   * Set Driver Duty Status (Online / Offline)
   */
  async setDutyStatus(isOnline: boolean, driverId: string = 'usr-delivery-01'): Promise<boolean> {
    try {
      const res = await fetchWithDeliveryAuth(`${API_BASE_URL}/delivery/duty`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId, isOnline }),
      });
      return res.ok;
    } catch {
      return false; // Silent graceful fallback in offline or standalone demo mode
    }
  },

  /**
   * Fetch Active Backend Offers for Driver
   */
  async fetchAvailableOffers(driverId: string = 'usr-delivery-01', lat?: number, lng?: number): Promise<any[]> {
    try {
      const coordsQs =
        typeof lat === 'number' && Number.isFinite(lat) && typeof lng === 'number' && Number.isFinite(lng)
          ? `&lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
          : '';
      const res = await fetchWithDeliveryAuth(`${API_BASE_URL}/delivery/offers?driverId=${encodeURIComponent(driverId)}${coordsQs}`);
      if (!res.ok) return [];
      const json = await res.json();
      const payload = json?.data ?? json;
      return Array.isArray(payload) ? payload : payload?.offers || [];
    } catch {
      return [];
    }
  },

  /**
   * Fetch Completed / Cancelled Order History for this Delivery Partner
   */
  async fetchOrderHistory(driverId?: string): Promise<any[]> {
    try {
      const qs = driverId ? `?driverId=${encodeURIComponent(driverId)}` : '';
      const res = await fetchWithDeliveryAuth(`${API_BASE_URL}/delivery/orders/history${qs}`);
      if (!res.ok) return [];
      const json = await res.json();
      const payload = json?.data ?? json;
      return Array.isArray(payload) ? payload : [];
    } catch {
      return [];
    }
  },

  /**
   * Check Delivery Partner Approval Status from Backend
   */
  async checkPartnerStatus(partnerId: string): Promise<any | null> {
    if (!partnerId) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/delivery/partners/${encodeURIComponent(partnerId)}`);
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data ?? json;
    } catch {
      return null;
    }
  },

  /**
   * Concurrency-safe atomic offer acceptance
   */
  async acceptOffer(
    orderId: string,
    driverId: string = 'usr-delivery-01',
  ): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
    try {
      const res = await fetchWithDeliveryAuth(`${API_BASE_URL}/delivery/offers/${encodeURIComponent(orderId)}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId }),
      });
      if (res.ok) return { ok: true };
      const json = await res.json().catch(() => null);
      return {
        ok: false,
        conflict: res.status === 409,
        error: json?.message || `Failed to accept order (${res.status})`,
      };
    } catch {
      return { ok: false, error: 'Network error while accepting order.' };
    }
  },

  /**
   * Advance order step (PICKUP, START_DELIVERY, COMPLETE_DELIVERY)
   */
  async advanceDeliveryStep(
    orderId: string,
    step: 'PICKUP' | 'START_DELIVERY' | 'COMPLETE_DELIVERY',
    driverId: string = 'usr-delivery-01',
    code?: string
  ): Promise<boolean> {
    try {
      const res = await fetchWithDeliveryAuth(`${API_BASE_URL}/delivery/orders/${encodeURIComponent(orderId)}/step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId, step, ...(code ? { code } : {}) }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  /**
   * Record Driver Real-time GPS Location
   */
  async recordLocation(
    orderId: string | null,
    coords: { lat: number; lng: number; heading?: number; speed?: number },
    driverId: string = 'usr-delivery-01'
  ): Promise<boolean> {
    try {
      const res = await fetchWithDeliveryAuth(`${API_BASE_URL}/delivery/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId,
          orderId,
          coords,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async fetchSlots(partnerId: string, date?: string): Promise<any | null> {
    try {
      const url = `${API_BASE_URL}/delivery/slots?partnerId=${encodeURIComponent(partnerId)}${date ? `&date=${date}` : ''}`;
      const res = await fetch(url, { headers: { ...getAuthHeaders() } });
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data ?? json;
    } catch {
      return null;
    }
  },

  async bookSlot(partnerId: string, slotCode: string, date?: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${API_BASE_URL}/delivery/slots/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ partnerId, slotCode, date }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) return { ok: false, error: json?.message || 'Booking failed' };
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Network error' };
    }
  },

  async cancelSlot(partnerId: string, bookingId: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/delivery/slots/${encodeURIComponent(bookingId)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ partnerId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async completeSlot(partnerId: string, bookingId: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/delivery/slots/${encodeURIComponent(bookingId)}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ partnerId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async fetchEarningsAndIncentives(partnerId: string, date?: string): Promise<any | null> {
    try {
      const url = `${API_BASE_URL}/delivery/earnings?partnerId=${encodeURIComponent(partnerId)}${date ? `&date=${date}` : ''}`;
      const res = await fetch(url, { headers: { ...getAuthHeaders() } });
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data ?? json;
    } catch {
      return null;
    }
  },

  async fetchWeeklyEarnings(partnerId: string, weekStart?: string): Promise<any | null> {
    try {
      const url = `${API_BASE_URL}/delivery/weekly-earnings?partnerId=${encodeURIComponent(partnerId)}${weekStart ? `&weekStart=${encodeURIComponent(weekStart)}` : ''}`;
      const res = await fetch(url, { headers: { ...getAuthHeaders() } });
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data ?? json;
    } catch {
      return null;
    }
  },
};

