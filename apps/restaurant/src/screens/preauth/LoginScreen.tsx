import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { getSupabaseClient } from '../../utils/supabase';
import { authService } from '../../services/authService';
import { legalService } from '../../services/legalService';
import { Phone, ArrowRight, ShieldCheck, UtensilsCrossed, AlertCircle } from 'lucide-react';
import { BusinessCategory, getPartnerPanelMeta } from '../../types/restaurant';

export const LoginScreen: React.FC = () => {
  const { setScreen, restaurant, updateRestaurant, showToast, isDemoMode } = useApp();
  const [mobileNumber, setMobileNumber] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const parseGoogleCallback = async (): Promise<{ email: string; name: string } | null> => {
      const hash = typeof window !== 'undefined' && window.location.hash ? window.location.hash.replace(/^#/, '') : '';
      if (hash.includes('access_token=')) {
        const params = new URLSearchParams(hash);
        const accessToken = params.get('access_token');
        if (accessToken) {
          const parts = accessToken.split('.');
          if (parts.length === 3) {
            try {
              const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
              const payload = JSON.parse(atob(base64));
              if (payload?.email) {
                window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
                const meta = payload.user_metadata || {};
                return {
                  email: payload.email,
                  name: meta.full_name || meta.name || payload.email.split('@')[0],
                };
              }
            } catch {}
          }
        }
      }
      const client = getSupabaseClient();
      if (!client) return null;
      const { data } = await client.auth.getSession();
      const sUser = data?.session?.user;
      if (!sUser?.email) return null;
      return {
        email: sUser.email,
        name: sUser.user_metadata?.full_name || sUser.user_metadata?.name || sUser.email.split('@')[0],
      };
    };

    parseGoogleCallback().then(async (gUser) => {
      if (!gUser?.email) return;
      try {
        const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
        const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
        const apiBase =
          (import.meta as any)?.env?.VITE_API_BASE_URL ||
          (isHttps ? `${window.location.origin}/api/v1` : `http://${host}:4000/api/v1`);
        const res = await fetch(`${apiBase}/auth/google-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: gUser.email,
            fullName: gUser.name,
            role: 'RESTAURANT_OWNER',
          }),
        });
        const json = await res.json();
        const payload = json?.data ?? json;
        if (payload?.accessToken) {
          localStorage.setItem('feedo_restaurant_token', payload.accessToken);
          if (payload.refreshToken) localStorage.setItem('feedo_restaurant_refresh_token', payload.refreshToken);
          window.dispatchEvent(new Event('feedo-restaurant-auth-changed'));
        }
        if (payload?.restaurant) {
          updateRestaurant({
            id: payload.restaurant.id,
            restaurantName: payload.restaurant.name,
            ownerName: payload.restaurant.ownerName || gUser.name || '',
            ownerEmail: gUser.email,
            ownerPhone: payload.restaurant.ownerPhone || '',
            regStatus: payload.restaurant.isApproved ? 'APPROVED' : 'UNDER_REVIEW',
          });
          setScreen(payload.restaurant.isApproved ? 'dashboard' : 'verification_status');
          return;
        }
        updateRestaurant({
          ownerName: gUser.name || '',
          ownerEmail: gUser.email,
        });
        setScreen('register');
      } catch {
        setScreen('register');
      }
    });
  }, [setScreen]);

  const handleGoogleLogin = async () => {
    const client = getSupabaseClient();
    if (client) {
      const { error: oauthError } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (!oauthError) return;
    }
    const supabaseUrl =
      localStorage.getItem('feedo_supabase_url') ||
      (import.meta as any)?.env?.VITE_SUPABASE_URL ||
      'https://fhwzvnaihiplaedjxutk.supabase.co';
    const redirectTo = encodeURIComponent(window.location.origin);
    window.location.href = `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/authorize?provider=google&redirect_to=${redirectTo}`;
  };

  useEffect(() => {
    // Ensure permissions setup is completed before displaying login
    const hasPermissions = localStorage.getItem('feedo_permissions_setup_done') === 'true';
    if (!hasPermissions) {
      setScreen('welcome');
      return;
    }
  }, [setScreen]);

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    const trimmed = mobileNumber.trim();
    if (!trimmed) {
      showToast('Please enter your 10-digit mobile number', 'error');
      return;
    }

    if (!/^[6-9]\d{9}$/.test(trimmed)) {
      showToast('Please enter a valid 10-digit Indian mobile number', 'error');
      return;
    }

    setIsLoading(true);
    const cleanPhone = `+91 ${trimmed.slice(0, 5)} ${trimmed.slice(5)}`;
    updateRestaurant({ ownerPhone: cleanPhone });

    try {
      const res = await authService.sendOtp(cleanPhone);
      if (res.success) {
        showToast(res.data?.message || (isDemoMode ? 'OTP sent (Demo code: 123456)' : 'OTP sent to your phone'), 'info');
        setScreen('otp');
      } else {
        showToast(res.error?.message || 'Failed to send OTP', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Network error sending OTP', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-8">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 flex items-center justify-center p-2 shadow-sm">
              <img
                src="/feedo-logo.png"
                alt="FEEDO"
                className="w-full h-full object-contain"
              />
            </div>
            <span className="text-3xl font-black tracking-tight text-slate-900 font-heading">
              Feed<span className="text-[#D4AF37]">o</span>
            </span>
          </div>

          <div className="flex items-center gap-2 mb-3">
            <span className={`text-[11px] font-bold border px-3 py-0.5 rounded-full uppercase tracking-wider ${getPartnerPanelMeta(restaurant.businessCategory).badgeClass}`}>
              {getPartnerPanelMeta(restaurant.businessCategory).badgeLabel}
            </span>
            <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md border border-slate-200">
              Mobile Login
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 w-full bg-slate-100 p-1 rounded-2xl border border-slate-200 mb-3">
            {([
              { id: 'FOOD', label: 'Restaurant' },
              { id: 'GROCERIES', label: 'Feedo Mart' },
              { id: 'MEAT', label: 'Feedo Meat' },
            ] as { id: BusinessCategory; label: string }[]).map((opt) => {
              const active = (restaurant.businessCategory || 'FOOD') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateRestaurant({ businessCategory: opt.id })}
                  className={`py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500">
            Sign in to your {getPartnerPanelMeta(restaurant.businessCategory).storeLabel.toLowerCase()} management portal
          </p>
        </div>

        {/* Google Sign-In (No OTP) */}
        <div className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-feedo-50 border border-feedo-200 text-xs text-slate-700 text-center">
            Sign in with your Google account to open your Partner Dashboard or complete basic restaurant details.
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-feedo-500 to-feedo-600 hover:from-feedo-600 hover:to-feedo-700 text-white font-bold text-sm shadow-lg shadow-feedo-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>Continue with Google</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Official Auth Footer */}
        <div className="mt-5 text-center">
          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Official FEEDO Partner Authentication
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginScreen;
