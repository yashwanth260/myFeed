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

export function startSupabaseGoogleSignIn(): void {
  const supabaseUrl =
    (import.meta as any).env?.VITE_SUPABASE_URL ||
    'https://fhwzvnaihiplaedjxutk.supabase.co';

  const isNative =
    Capacitor.isNativePlatform() ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.protocol === 'capacitor:'));
  const targetRedirect = isNative ? APP_CALLBACK_URL : window.location.origin;
  const authUrl = `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(targetRedirect)}`;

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

    const parts = accessToken.split('.');
    if (parts.length === 3) {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64));
      if (payload?.sub || payload?.email) {
        const meta = payload.user_metadata || {};
        return {
          id: payload.sub || '',
          email: payload.email || '',
          name: meta.full_name || meta.name || payload.email?.split('@')[0] || 'Restaurant Partner',
          avatarUrl: meta.avatar_url,
          accessToken,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function consumeSupabaseGoogleCallback(): Promise<GoogleOAuthUser | null> {
  if (typeof window === 'undefined' || !window.location.hash) return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.includes('access_token=')) return null;

  const params = new URLSearchParams(hash);
  const accessToken = params.get('access_token');
  if (!accessToken) return null;

  const user = await parseTokenToUser(accessToken);
  if (user) {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  }
  return user;
}

export function registerGoogleCallbackListener(onUser: (user: GoogleOAuthUser) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: { remove: () => Promise<void> } | null = null;
  CapApp.addListener('appUrlOpen', async ({ url }) => {
    if (!url || !url.includes('access_token=')) return;
    try {
      await Browser.close();
    } catch {}
    const hashPart = url.split('#')[1] || url.split('?')[1] || '';
    const params = new URLSearchParams(hashPart);
    const accessToken = params.get('access_token');
    if (!accessToken) return;
    const user = await parseTokenToUser(accessToken);
    if (user) onUser(user);
  }).then((h) => {
    handle = h;
  });
  return () => {
    handle?.remove().catch(() => {});
  };
}
