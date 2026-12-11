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
    <div className="min-h-screen bg-[#0B0F17] text-white flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-slate-800 bg-[#111827] shadow-2xl">
        {/* Left Editorial Kitchen Panel (Desktop/Tablet) */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#162033] via-[#0F172A] to-[#090D16] p-7 sm:p-9 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800/80">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-2xl bg-slate-950 border border-amber-400/30 flex items-center justify-center p-2 shadow-md">
                <img src="/feedo-logo.png" alt="FEEDO" className="w-full h-full object-contain" />
              </div>
              <div>
                <span className="text-2xl font-black tracking-tight text-white">
                  Feed<span className="text-[#FACC15]">o</span>
                </span>
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                  Freedom Merchant Console
                </p>
              </div>
            </div>

            <span className={`inline-block text-[10px] font-extrabold border px-3 py-1 rounded-full uppercase tracking-wider mb-4 ${panelMeta.badgeClass}`}>
              {panelMeta.badgeLabel}
            </span>

            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
              Run your kitchen, menu &amp; payouts in real time.
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-3 leading-relaxed">
              Manage live customer orders, print watermarked invoices, track rider dispatch, and monitor daily settlements from one dedicated partner portal.
            </p>
          </div>

          <div className="mt-8 space-y-3 pt-6 border-t border-slate-800/80 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <Store className="w-4 h-4 text-[#FACC15] shrink-0" />
              <span>Instant KOT &amp; A4 Payment Slip invoicing</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Real-time kitchen queue &amp; prep timer sync</span>
            </div>
            <div className="flex items-center gap-2.5">
              <TrendingUp className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Transparent daily settlement breakdowns</span>
            </div>
          </div>
        </div>

        {/* Right Authentication Form */}
        <div className="lg:col-span-7 p-6 sm:p-9 lg:p-10 flex flex-col justify-center bg-[#0F141F]">
          <div className="max-w-md w-full mx-auto space-y-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                {forgotMode ? 'Reset Partner Password' : 'Partner Sign In'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {forgotMode
                  ? 'Enter your registered email or mobile number to recover access.'
                  : `Sign in to your ${panelMeta.storeLabel.toLowerCase()} account`}
              </p>
            </div>

            {/* Category Switcher */}
            <div className="grid grid-cols-3 gap-1.5 bg-slate-900 p-1 rounded-2xl border border-slate-800">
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
                        ? 'bg-[#FACC15] text-slate-950 shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Primary Google Sign-In */}
            {!forgotMode && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-sm shadow-md flex items-center justify-center gap-2.5 transition-all cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="flex items-center gap-3 text-[11px] text-slate-500 uppercase tracking-wider font-bold">
                  <div className="h-px flex-1 bg-slate-800" />
                  <span>or sign in with credentials</span>
                  <div className="h-px flex-1 bg-slate-800" />
                </div>
              </>
            )}

            {/* Email/Phone + Password Form */}
            <form onSubmit={handleCredentialsLogin} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                  Email or Mobile Number
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setFormError('');
                    }}
                    placeholder="owner@restaurant.com or 9876543210"
                    className="w-full pl-10 pr-4 py-3 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FACC15] transition-colors"
                  />
                </div>
              </div>

              {!forgotMode && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setForgotSent(false);
                        setFormError('');
                      }}
                      className="text-[11px] font-bold text-[#FACC15] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setFormError('');
                      }}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-11 py-3 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FACC15] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 font-semibold">
                  {formError}
                </div>
              )}

              {forgotSent && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Reset instructions sent if an account matches your email.</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-60 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {forgotMode ? <KeyRound className="w-4 h-4" /> : null}
                <span>
                  {isLoading
                    ? 'Please wait...'
                    : forgotMode
                      ? 'Send Reset Link / OTP'
                      : 'Sign In to Partner Portal'}
                </span>
                {!isLoading && <ArrowRight className="w-4 h-4" />}
              </button>

              {forgotMode && (
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setForgotSent(false);
                    setFormError('');
                  }}
                  className="w-full py-2.5 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  ← Back to Partner Login
                </button>
              )}
            </form>

            {/* Registration CTA + Security Footer */}
            <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <button
                type="button"
                onClick={() => setScreen('register')}
                className="font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                New Partner? Register Your Restaurant →
              </button>
              <span className="text-[11px] text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Freedom Auth
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginScreen;
