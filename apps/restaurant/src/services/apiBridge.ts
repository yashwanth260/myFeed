/**
 * CraveCart Restaurant Partner API Bridge
 * Connects the Feedo Restaurant Partner Application with the CraveCart Core Backend (Port 4000).
 * Handles live kitchen orders, status transitions (ACCEPT, PREPARING, READY_FOR_PICKUP),
 * menu stock toggles, and catalog sync.
 */

const getBaseUrl = (): string => {
  const viteUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
  if (viteUrl) return viteUrl;
  if (typeof process !== 'undefined' && (process.env as any)?.REACT_APP_API_URL) {
    return (process.env as any).REACT_APP_API_URL;
  }
  if (typeof window !== 'undefined' && window.location?.protocol === 'https:') {
    return `${window.location.origin}/api/v1`;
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
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

async function refreshRestaurantToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refreshToken = window.localStorage.getItem('feedo_restaurant_refresh_token');
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      window.localStorage.removeItem('feedo_restaurant_token');
      window.localStorage.removeItem('feedo_restaurant_refresh_token');
      window.dispatchEvent(new Event('feedo-restaurant-auth-expired'));
      return null;
    }
    const json = await res.json();
    const payload = json?.data ?? json;
    if (payload?.accessToken) {
      window.localStorage.setItem('feedo_restaurant_token', payload.accessToken);
      if (payload.refreshToken) {
        window.localStorage.setItem('feedo_restaurant_refresh_token', payload.refreshToken);
      }
      window.dispatchEvent(new Event('feedo-restaurant-auth-changed'));
      return payload.accessToken;
    }
  } catch {}
  return null;
}

async function fetchWithRestaurantAuth(url: string, init: RequestInit = {}): Promise<Response> {
  let res = await fetch(url, {
    ...init,
    headers: { ...(init.headers || {}), ...getAuthHeaders() },
  });
  if (res.status === 401) {
    const fresh = await refreshRestaurantToken();
    if (fresh) {
      res = await fetch(url, {
        ...init,
        headers: { ...(init.headers || {}), Authorization: `Bearer ${fresh}` },
      });
    } else if (typeof window !== 'undefined') {
      window.localStorage.removeItem('feedo_restaurant_token');
      window.dispatchEvent(new Event('feedo-restaurant-auth-expired'));
    }
  }
  return res;
}

export const restaurantApiBridge = {
  /**
   * Fetch active orders from CraveCart Backend
   */
  async fetchOrders(restaurantId: string = 'res-feedo-central'): Promise<any[]> {
    try {
      const res = await fetchWithRestaurantAuth(`${API_BASE_URL}/orders?restaurantId=${encodeURIComponent(restaurantId)}`);
      if (!res.ok) return [];
      const json = await res.json();
      const payload = json?.data ?? json;
      return Array.isArray(payload) ? payload : payload?.orders || [];
    } catch {
      return [];
    }
  },

  /**
   * Update Order Status (CONFIRMED, PREPARING, READY_FOR_PICKUP, REJECTED)
   */
  async updateOrderStatus(orderId: string, status: string, notes?: string): Promise<boolean> {
    const statusAliasMap: Record<string, string> = {
      RESTAURANT_ACCEPTED: 'CONFIRMED',
      RESTAURANT_REJECTED: 'REJECTED',
      ASSIGNING_RIDER: 'PREPARING',
      RIDER_ASSIGNED: 'PREPARING',
      ACCEPTED: 'CONFIRMED',
      READY: 'READY_FOR_PICKUP',
    };
    const normalizedStatus = statusAliasMap[status] || status;
    try {
      const res = await fetchWithRestaurantAuth(`${API_BASE_URL}/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: normalizedStatus,
          ...(notes ? { notes, rejectionReason: notes } : {}),
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  /**
   * Fetch Restaurant Menu Items
   */
  async fetchMenu(restaurantId: string = 'res-feedo-central'): Promise<any[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/restaurants/${encodeURIComponent(restaurantId)}/menu`);
      if (!res.ok) return [];
      const json = await res.json();
      const payload = json?.data ?? json;
      return Array.isArray(payload) ? payload : payload?.items || [];
    } catch {
      return [];
    }
  },

  /**
   * Register or sync Restaurant profile to Backend PostgreSQL + obtain JWT
   */
  async registerRestaurant(r: any): Promise<{ ok: boolean; data?: any; error?: string }> {
    try {
      const res = await fetch(`${API_BASE_URL}/restaurants/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: r.id,
          name: r.name || r.restaurantName,
          restaurantName: r.restaurantName || r.name,
          restaurantType: r.restaurantType,
          businessCategory: r.businessCategory || 'FOOD',
          latitude: r.latitude,
          longitude: r.longitude,
          password: r.password,
          ownerName: r.ownerName,
          ownerPhone: r.ownerPhone || r.phone,
          ownerEmail: r.ownerEmail,
          altPhone: r.altPhone,
          phone: r.ownerPhone || r.phone,
          address: r.address,
          city: r.city,
          state: r.state,
          pincode: r.pincode,
          landmark: r.landmark,
          cuisines: r.cuisines,
          fssaiNumber: r.fssaiNumber,
          panNumber: r.panNumber,
          aadhaarNumber: r.aadhaarNumber,
          gstNumber: r.gstNumber,
          bankAccount: r.bankAccount,
          bankName: r.bankName,
          ifscCode: r.ifscCode,
          ...(r.description ? { description: r.description } : {}),
          ...(r.logoUrl ? { logoUrl: r.logoUrl } : {}),
          ...(r.coverUrl ? { coverUrl: r.coverUrl } : {}),
          ...(Array.isArray(r.documents) ? { documents: r.documents } : {}),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return { ok: false, error: json?.message || `Server returned ${res.status}` };
      }
      const payload = json?.data ?? json;
      const jwt = payload?.accessToken;
      const refreshJwt = payload?.refreshToken;
      if (typeof window !== 'undefined') {
        if (jwt) window.localStorage.setItem('feedo_restaurant_token', jwt);
        if (refreshJwt) window.localStorage.setItem('feedo_restaurant_refresh_token', refreshJwt);
        if (jwt || refreshJwt) window.dispatchEvent(new Event('feedo-restaurant-auth-changed'));
      }
      return { ok: true, data: payload };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Network error connecting to Feedo server' };
    }
  },

  /**
   * Fetch Restaurant Verification / Approval Status from Backend
   */
  async checkRestaurantStatus(restaurantId: string): Promise<any | null> {
    if (!restaurantId) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/restaurants/${encodeURIComponent(restaurantId)}`);
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data ?? json;
    } catch {
      return null;
    }
  },

  /**
   * Add Menu Item to Backend PostgreSQL
   */
  async addMenuItem(restaurantId: string, item: any): Promise<any | null> {
    try {
      const res = await fetch(`${API_BASE_URL}/restaurants/${encodeURIComponent(restaurantId)}/menu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(item),
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json.data || json;
    } catch {
      return null;
    }
  },

  /**
   * Toggle Item Stock Availability
   */
  async toggleItemStock(restaurantId: string, itemId: string, isAvailable: boolean): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/restaurants/${encodeURIComponent(restaurantId)}/menu/${encodeURIComponent(itemId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ isAvailable }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },
};

