import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { App as CapApp } from '@capacitor/app';

export interface GoogleOAuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  accessToken: string;
}

const APP_CALLBACK_URL = 'https://feedo-core-api.onrender.com/api/v1/auth/oauth-callback?scheme=com.restaurant.feedo';

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4 !== 0) {
      base64 += '=';
    }
    const jsonStr = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export function startSupabaseGoogleSignIn(): void {
  const isNative = Capacitor.isNativePlatform();
  const useDirectGoogle =
    (import.meta as any).env?.VITE_USE_DIRECT_GOOGLE_OAUTH === 'true' ||
    Boolean((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID);

  let authUrl = '';
  if (useDirectGoogle) {
    const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const isCapacitorLocal = isHttps && (host === 'localhost' || host === '127.0.0.1');
    const apiBase =
      (import.meta as any).env?.VITE_API_BASE_URL ||
      (isCapacitorLocal || isHttps
        ? 'https://feedo-core-api.onrender.com/api/v1'
        : `http://${host}:4000/api/v1`);
    const q = new URLSearchParams(
      isNative
        ? { scheme: 'com.restaurant.feedo' }
        : { redirect_to: window.location.origin },
    );
    authUrl = `${apiBase.replace(/\/+$/, '')}/auth/google/start?${q.toString()}`;
  } else {
    const supabaseUrl =
      (import.meta as any).env?.VITE_SUPABASE_URL ||
      'https://fhwzvnaihiplaedjxutk.supabase.co';
    const targetRedirect = isNative ? APP_CALLBACK_URL : window.location.origin;
    authUrl = `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(targetRedirect)}`;
  }

  if (isNative) {
    Browser.open({ url: authUrl }).catch(() => {
      window.location.href = authUrl;
    });
  } else {
    window.location.href = authUrl;
  }
}

async function parseTokenToUser(accessToken: string): Promise<GoogleOAuthUser | null> {
  const supabaseUrl =
    (import.meta as any).env?.VITE_SUPABASE_URL ||
    'https://fhwzvnaihiplaedjxutk.supabase.co';
  const anonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';

  try {
    if (anonKey) {
      const res = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: anonKey,
        },
      });
      if (res.ok) {
        const user = await res.json();
        return {
          id: user.id,
          email: user.email || '',
          name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Restaurant Partner',
          avatarUrl: user.user_metadata?.avatar_url,
          accessToken,
        };
      }
    }

    const payload = decodeJwtPayload(accessToken);
    if (payload?.sub || payload?.email) {
      const meta = payload.user_metadata || {};
      return {
        id: payload.sub || '',
        email: payload.email || '',
        name: payload.name || meta.full_name || meta.name || payload.email?.split('@')[0] || 'Restaurant Partner',
        avatarUrl: payload.picture || meta.avatar_url,
        accessToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function extractAccessTokenFromUrl(url: string): string | null {
  if (!url || !url.includes('access_token=')) return null;
  const hashPart = url.includes('#') ? url.split('#')[1] : url.split('?')[1] || '';
  const params = new URLSearchParams(hashPart);
  return params.get('access_token');
}

export async function consumeSupabaseGoogleCallback(): Promise<GoogleOAuthUser | null> {
  if (typeof window !== 'undefined' && window.location.hash?.includes('access_token=')) {
    const accessToken = extractAccessTokenFromUrl(window.location.href);
    if (accessToken) {
      const user = await parseTokenToUser(accessToken);
      if (user) {
        window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
        return user;
      }
    }
  }

  if (Capacitor.isNativePlatform()) {
    try {
      const launch = await CapApp.getLaunchUrl();
      const accessToken = launch?.url ? extractAccessTokenFromUrl(launch.url) : null;
      if (accessToken) {
        try { await Browser.close(); } catch {}
        return await parseTokenToUser(accessToken);
      }
    } catch {}
  }

  return null;
}

export function registerGoogleCallbackListener(onUser: (user: GoogleOAuthUser) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: { remove: () => Promise<void> } | null = null;
  CapApp.addListener('appUrlOpen', async ({ url }) => {
    const accessToken = extractAccessTokenFromUrl(url);
    if (!accessToken) return;
    try {
      await Browser.close();
    } catch {}
    const user = await parseTokenToUser(accessToken);
    if (user) onUser(user);
  }).then((h) => {
    handle = h;
  });
  return () => {
    handle?.remove().catch(() => {});
  };
}
