export interface GoogleOAuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  accessToken: string;
}

export function startSupabaseGoogleSignIn(): void {
  const supabaseUrl =
    (import.meta as any).env?.VITE_SUPABASE_URL ||
    'https://fhwzvnaihiplaedjxutk.supabase.co';
  const redirectTo = encodeURIComponent(window.location.origin);
  window.location.href = `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/authorize?provider=google&redirect_to=${redirectTo}`;
}

export async function consumeSupabaseGoogleCallback(): Promise<GoogleOAuthUser | null> {
  if (typeof window === 'undefined' || !window.location.hash) return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.includes('access_token=')) return null;

  const params = new URLSearchParams(hash);
  const accessToken = params.get('access_token');
  if (!accessToken) return null;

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
        window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
        return {
          id: user.id,
          email: user.email || '',
          name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Delivery Partner',
          avatarUrl: user.user_metadata?.avatar_url,
          accessToken,
        };
      }
    }

    // Fallback: decode Supabase JWT access_token directly when anonKey is not configured
    const parts = accessToken.split('.');
    if (parts.length === 3) {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64));
      if (payload?.sub || payload?.email) {
        window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
        const meta = payload.user_metadata || {};
        return {
          id: payload.sub || '',
          email: payload.email || '',
          name: meta.full_name || meta.name || payload.email?.split('@')[0] || 'Delivery Partner',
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
