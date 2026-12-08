import { mockLoginHistory } from '../data/mockProfile';

export type LoginEventType = 'LOGIN' | 'GO_ONLINE' | 'GO_OFFLINE';

export interface LoginHistoryRecord {
  id: string;
  eventType: LoginEventType;
  device: string;
  location: string;
  ipAddress: string;
  timestamp: string;
  status: 'CURRENT' | 'PAST';
  details?: string;
}

const STORAGE_KEY = 'feedo_delivery_login_history';
const ONLINE_START_KEY = 'feedo_delivery_online_started_at';

function getApiBaseUrl(): string {
  const viteUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
  if (viteUrl) return viteUrl;
  if (typeof window !== 'undefined' && window.location?.protocol === 'https:') {
    return '/api/v1';
  }
  const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
  return `http://${host}:4000/api/v1`;
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Feedo Partner App';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'Android Mobile Browser';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iPhone / iOS Safari';
  if (/windows/i.test(ua)) return 'Windows Desktop Browser';
  if (/macintosh/i.test(ua)) return 'Mac Desktop Browser';
  return 'Mobile Web Browser';
}

export function getLoginHistory(): LoginHistoryRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return mockLoginHistory.map((item) => ({
    ...item,
    eventType: 'LOGIN' as LoginEventType,
    status: item.status === 'CURRENT' ? 'CURRENT' : 'PAST',
  }));
}

export function recordLoginHistoryEvent(params: {
  eventType: LoginEventType;
  location?: string;
  details?: string;
}): LoginHistoryRecord[] {
  const existing = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as LoginHistoryRecord[];
      }
    } catch {}
    return [] as LoginHistoryRecord[];
  })();

  const updatedExisting = existing.map((item) => ({
    ...item,
    status: 'PAST' as const,
  }));

  const now = new Date();
  const formattedTime = now.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  if (params.eventType === 'GO_ONLINE') {
    try {
      sessionStorage.setItem(ONLINE_START_KEY, String(now.getTime()));
    } catch {}
  }

  let extraDetails = params.details;
  if (params.eventType === 'GO_OFFLINE') {
    try {
      const startStr = sessionStorage.getItem(ONLINE_START_KEY);
      if (startStr) {
        const diffMins = Math.max(1, Math.round((now.getTime() - Number(startStr)) / 60000));
        extraDetails = `Session duration: ${diffMins} min${diffMins === 1 ? '' : 's'}`;
        sessionStorage.removeItem(ONLINE_START_KEY);
      }
    } catch {}
  }

  const nextEntry: LoginHistoryRecord = {
    id: `lh-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    eventType: params.eventType,
    device: detectDeviceLabel(),
    location: params.location || 'Bengaluru • Active Zone',
    ipAddress: typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1',
    timestamp: formattedTime,
    status: params.eventType === 'GO_OFFLINE' ? 'PAST' : 'CURRENT',
    details: extraDetails,
  };

  const nextList = [nextEntry, ...updatedExisting].slice(0, 50);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // ignore quota errors
  }

  // Sync to Supabase PostgreSQL via backend API
  try {
    fetch(`${getApiBaseUrl()}/delivery/login-history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        driverId: 'usr-delivery-01',
        eventType: nextEntry.eventType,
        device: nextEntry.device,
        location: nextEntry.location,
        ipAddress: nextEntry.ipAddress,
        timestamp: nextEntry.timestamp,
        status: nextEntry.status,
        details: nextEntry.details,
      }),
    }).catch(() => {});
  } catch {}

  return nextList;
}

export async function fetchLoginHistoryFromBackend(driverId = 'usr-delivery-01'): Promise<LoginHistoryRecord[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/delivery/login-history?driverId=${encodeURIComponent(driverId)}`);
    if (!res.ok) return getLoginHistory();
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
    if (rows.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
      return rows;
    }
  } catch {}
  return getLoginHistory();
}
