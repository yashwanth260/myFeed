import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { authService } from '../../services/authService';
import { startSupabaseGoogleSignIn } from '../../utils/supabaseGoogleAuth';
import {
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
  Mail,
  Lock,
  Store,
  TrendingUp,
  Clock,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';
import { BusinessCategory, getPartnerPanelMeta } from '../../types/restaurant';

export const LoginScreen: React.FC = () => {
  const { setScreen, restaurant, updateRestaurant, showToast, isDemoMode } = useApp();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  useEffect(() => {
    const hasPermissions = localStorage.getItem('feedo_permissions_setup_done') === 'true';
    if (!hasPermissions) {
      localStorage.setItem('feedo_permissions_setup_done', 'true');
    }
  }, []);

  const handleGoogleLogin = () => {
    setFormError('');
    startSupabaseGoogleSignIn();
  };

  const handleCredentialsLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const raw = identifier.trim();
    const digits = raw.replace(/\D/g, '').slice(-10);
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
    const isPhone = /^[6-9]\d{9}$/.test(digits);

    if (!isEmail && !isPhone) {
      setFormError('Enter a valid registered email address or 10-digit mobile number.');
      return;
    }

    if (forgotMode) {
      setIsLoading(true);
      try {
        if (isPhone) {
          const cleanPhone = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
          updateRestaurant({ ownerPhone: cleanPhone });
          await authService.sendOtp(cleanPhone);
          showToast(isDemoMode ? 'Reset OTP sent (Demo: 123456)' : 'Reset OTP sent to your mobile', 'success');
          setScreen('otp');
        } else {
          setForgotSent(true);
          showToast('Password reset instructions sent to your registered email.', 'success');
        }
      } catch (err: any) {
        setFormError(err?.message || 'Could not process password reset.');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (!password || password.length < 6) {
      setFormError('Please enter your password (minimum 6 characters).');
      return;
    }

    setIsLoading(true);
    try {
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
      const apiBase =
        (import.meta as any)?.env?.VITE_API_BASE_URL ||
        (isHttps ? `${window.location.origin}/api/v1` : `http://${host}:4000/api/v1`);

      if (isEmail) {
        const res = await fetch(`${apiBase}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: raw.toLowerCase(), password }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.message || 'Invalid email or password');
        }
        const payload = json?.data ?? json;
        if (payload?.accessToken) {
          localStorage.setItem('feedo_restaurant_token', payload.accessToken);
          if (payload.refreshToken) {
            localStorage.setItem('feedo_restaurant_refresh_token', payload.refreshToken);
          }
          window.dispatchEvent(new Event('feedo-restaurant-auth-changed'));
        }
        if (payload?.user) {
          updateRestaurant({
            ownerName: payload.user.fullName || restaurant.ownerName,
            ownerEmail: payload.user.email || raw.toLowerCase(),
            ownerPhone: payload.user.phone || restaurant.ownerPhone,
          });
        }
        showToast('Signed in to Restaurant Partner portal!', 'success');
        setScreen(restaurant.regStatus === 'UNDER_REVIEW' ? 'verification_status' : 'dashboard');
        return;
      }

      const cleanPhone = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
      updateRestaurant({ ownerPhone: cleanPhone });
      const res = await authService.sendOtp(cleanPhone);
      if (res.success) {
        showToast(res.data?.message || (isDemoMode ? 'OTP sent (Demo: 123456)' : 'OTP sent to your phone'), 'info');
        setScreen('otp');
      } else {
        throw new Error(res.error?.message || 'Login failed');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Sign in failed. Check your credentials and retry.');
    } finally {
      setIsLoading(false);
    }
  };

  const panelMeta = getPartnerPanelMeta(restaurant.businessCategory);

  return (
    <div className="min-h-screen bg-[#0A0A0D] flex flex-col justify-center items-center p-3 sm:p-4 pb-20 relative overflow-hidden">
      {/* Background Luxury Ambient Glow */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-96 h-96 bg-[#D4AF37]/10 rounded-full blur-[130px] pointer-events-none" />

      <div className="relative w-full max-w-xl bg-[#121218] border border-[#D4AF37]/30 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-5">
        {/* Top Branding Header (matches Customer Login Page) */}
        <div className="text-center">
          <div className="flex flex-col items-center justify-center gap-2">
            <img
              src="/feedo-logo.png"
              alt="Feedo"
              className="w-16 h-16 object-contain drop-shadow-[0_4px_16px_rgba(212,175,55,0.35)]"
            />
            <span className="text-2xl font-black tracking-tight text-white">
              Feed<span className="text-[#D4AF37]">o</span>
            </span>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]/80">
              Eat Happy, Live Hearty
            </p>
          </div>

          <h2 className="text-lg sm:text-xl font-extrabold text-white mt-3">
            Restaurant Partner Login &amp; Registration
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Sign in with Google to log in or register
          </p>
        </div>

        {/* Category Switcher */}
        <div className="grid grid-cols-3 gap-1.5 bg-black/40 p-1 rounded-2xl border border-white/10">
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
                className={`py-2 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#F0D060] text-black shadow-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Google Sign-In Box (matches Customer Login Page) */}
        <div className="space-y-4 py-1">
          <div className="p-4 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 text-center space-y-1.5">
            <p className="text-xs font-bold text-[#D4AF37]">Fast &amp; Secure Sign-In</p>
            <p className="text-[11px] text-gray-300">
              Sign in with your Google account, then enter your basic {panelMeta.storeLabel.toLowerCase()} details.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F0D060] to-[#B8860B] text-black font-black text-sm shadow-lg hover:opacity-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Continue with Google</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default LoginScreen;
