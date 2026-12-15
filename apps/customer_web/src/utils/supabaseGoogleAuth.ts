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

const APP_CALLBACK_URL = 'https://feedo-core-api.onrender.com/api/v1/auth/oauth-callback?scheme=com.customer.feedo';

// Module-level deduplication lock (prevents StrictMode double-mounts & duplicate POST /auth/google-session calls)
const processedTokens = new Set<string>();
let inFlightCallbackPromise: Promise<GoogleOAuthUser | null> | null = null;
let lastTokenHash = '';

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

export function hasPendingGoogleCallbackInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const href = `${window.location.hash || ''}${window.location.search || ''}`;
  return href.includes('access_token=') || href.includes('id_token=');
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
        ? { scheme: 'com.customer.feedo' }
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
  const useDirectGoogle =
    (import.meta as any).env?.VITE_USE_DIRECT_GOOGLE_OAUTH === 'true' ||
    Boolean((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID);

  try {
    // When using Direct Google OAuth, never send a Google id_token to Supabase /auth/v1/user
    if (!useDirectGoogle) {
      const supabaseUrl =
        (import.meta as any).env?.VITE_SUPABASE_URL ||
        'https://fhwzvnaihiplaedjxutk.supabase.co';
      const anonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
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
            name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Feedo User',
            avatarUrl: user.user_metadata?.avatar_url,
            accessToken,
          };
        }
      }
    }

    const payload = decodeJwtPayload(accessToken);
    if (payload?.sub || payload?.email) {
      const meta = payload.user_metadata || {};
      return {
        id: payload.sub || '',
        email: payload.email || '',
        name: payload.name || meta.full_name || meta.name || payload.email?.split('@')[0] || 'Feedo User',
        avatarUrl: payload.picture || meta.avatar_url,
        accessToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function extractAccessTokenFromUrl(url: string): string | null {
  if (!url) return null;
  if (url.includes('#')) {
    const hashParams = new URLSearchParams(url.split('#')[1]);
    const t = hashParams.get('access_token') || hashParams.get('id_token');
    if (t) return t;
  }
  if (url.includes('?')) {
    const queryStr = url.split('?')[1].split('#')[0];
    const queryParams = new URLSearchParams(queryStr);
    const t = queryParams.get('access_token') || queryParams.get('id_token');
    if (t) return t;
  }
  return null;
}

export async function consumeSupabaseGoogleCallback(): Promise<GoogleOAuthUser | null> {
  if (inFlightCallbackPromise) return inFlightCallbackPromise;

  inFlightCallbackPromise = (async () => {
    if (typeof window !== 'undefined' && hasPendingGoogleCallbackInUrl()) {
      const accessToken = extractAccessTokenFromUrl(window.location.href);
      if (accessToken) {
        if (processedTokens.has(accessToken)) return null;
        processedTokens.add(accessToken);
        lastTokenHash = accessToken;
        window.history.replaceState({}, document.title, window.location.pathname);
        const user = await parseTokenToUser(accessToken);
        if (user) return user;
      }
    }

    if (Capacitor.isNativePlatform()) {
      try {
        const launch = await CapApp.getLaunchUrl();
        const accessToken = launch?.url ? extractAccessTokenFromUrl(launch.url) : null;
        if (accessToken && !processedTokens.has(accessToken)) {
          processedTokens.add(accessToken);
          lastTokenHash = accessToken;
          try { await Browser.close(); } catch {}
          return await parseTokenToUser(accessToken);
        }
      } catch {}
    }

    return null;
  })().finally(() => {
    setTimeout(() => {
      inFlightCallbackPromise = null;
    }, 300);
  });

  return inFlightCallbackPromise;
}

export function registerGoogleCallbackListener(onUser: (user: GoogleOAuthUser) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: { remove: () => Promise<void> } | null = null;
  let active = true;
  CapApp.addListener('appUrlOpen', async ({ url }) => {
    const accessToken = extractAccessTokenFromUrl(url);
    if (!accessToken || processedTokens.has(accessToken) || accessToken === lastTokenHash) return;
    processedTokens.add(accessToken);
    lastTokenHash = accessToken;
    try { await Browser.close(); } catch {}
    const user = await parseTokenToUser(accessToken);
    if (user && active) onUser(user);
  }).then((h) => {
    if (!active) {
      h?.remove().catch(() => {});
    } else {
      handle = h;
    }
  });
  return () => {
    active = false;
    handle?.remove().catch(() => {});
  };
}
