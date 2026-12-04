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

export const deliveryApiBridge = {
  /**
   * Set Driver Duty Status (Online / Offline)
   */
  async setDutyStatus(isOnline: boolean, driverId: string = 'usr-delivery-01'): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/delivery/duty`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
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
  async fetchAvailableOffers(driverId: string = 'usr-delivery-01'): Promise<any[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/delivery/offers?driverId=${encodeURIComponent(driverId)}`, {
        headers: { ...getAuthHeaders() },
      });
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
      const res = await fetch(`${API_BASE_URL}/delivery/orders/history${qs}`, {
        headers: { ...getAuthHeaders() },
      });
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
  async acceptOffer(orderId: string, driverId: string = 'usr-delivery-01'): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/delivery/offers/${encodeURIComponent(orderId)}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ driverId }),
      });
      return res.ok;
    } catch {
      return false;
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
      const res = await fetch(`${API_BASE_URL}/delivery/orders/${encodeURIComponent(orderId)}/step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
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
      const res = await fetch(`${API_BASE_URL}/delivery/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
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
};

