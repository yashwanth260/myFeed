import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AccountStatus } from '../../types';
import { ApplicationStatusScreens } from './ApplicationStatusScreens';
import { PartnerRegistrationWizard } from './PartnerRegistrationWizard';
import { startSupabaseGoogleSignIn, consumeSupabaseGoogleCallback, registerGoogleCallbackListener, GoogleOAuthUser } from '../../utils/supabaseGoogleAuth';
import {
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  UserPlus,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Wallet,
  Calendar,
  Heart,
  Clock,
  RotateCw,
} from 'lucide-react';

interface AuthViewProps {
  onSuccessLogin: () => void;
  onOpenSupport?: () => void;
}

interface CarouselBanner {
  id: string;
  badge: string;
  badgeColor: string;
  badgeTextColor: string;
  badgeBorder: string;
  title: string;
  description: string;
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
  bgGradient: string;
  borderColor: string;
}

const FIVE_LOGIN_BANNERS: CarouselBanner[] = [
  {
    id: 'banner-1',
    badge: 'HIGH FEEDO PAY POTENTIAL',
    badgeColor: 'bg-amber-100',
    badgeTextColor: 'text-amber-950',
    badgeBorder: 'border-amber-300',
    title: 'Earn Up to ₹35,000 / Month',
    description: 'Drive less, deliver smarter, and earn clearly with instant incentives and transparent trip pay.',
    icon: Wallet,
    iconBg: 'bg-amber-100 text-amber-900 border-amber-300',
    iconColor: 'text-amber-900',
    bgGradient: 'from-amber-50/90 via-yellow-50/50 to-white',
    borderColor: 'border-amber-200/80',
  },
  {
    id: 'banner-2',
    badge: 'ON-TIME SETTLEMENTS',
    badgeColor: 'bg-emerald-100',
    badgeTextColor: 'text-emerald-950',
    badgeBorder: 'border-emerald-300',
    title: 'Automatic Wednesday Payouts',
    description: 'Weekly automated settlements sent straight to your registered bank account or UPI.',
    icon: Calendar,
    iconBg: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    iconColor: 'text-emerald-900',
    bgGradient: 'from-emerald-50/90 via-emerald-50/30 to-white',
    borderColor: 'border-emerald-200/80',
  },
  {
    id: 'banner-3',
    badge: 'ZERO PLATFORM CUT',
    badgeColor: 'bg-rose-100',
    badgeTextColor: 'text-rose-950',
    badgeBorder: 'border-rose-300',
    title: '100% Customer Tips to You',
    description: 'Every rupee tipped by customers is transferred directly to your balance with zero deductions.',
    icon: Heart,
    iconBg: 'bg-rose-100 text-rose-900 border-rose-300',
    iconColor: 'text-rose-900',
    bgGradient: 'from-rose-50/90 via-rose-50/30 to-white',
    borderColor: 'border-rose-200/80',
  },
  {
    id: 'banner-4',
    badge: 'YOUR SCHEDULE, YOUR WAY',
    badgeColor: 'bg-sky-100',
    badgeTextColor: 'text-sky-950',
    badgeBorder: 'border-sky-300',
    title: 'Flexible Hours & Delivery Zones',
    description: 'Deliver full-time or part-time in your favorite local cluster with complete scheduling freedom.',
    icon: Clock,
    iconBg: 'bg-sky-100 text-sky-900 border-sky-300',
    iconColor: 'text-sky-900',
    bgGradient: 'from-sky-50/90 via-sky-50/30 to-white',
    borderColor: 'border-sky-200/80',
  },
  {
    id: 'banner-5',
    badge: 'RIDER SAFETY FIRST',
    badgeColor: 'bg-purple-100',
    badgeTextColor: 'text-purple-950',
    badgeBorder: 'border-purple-300',
    title: '24/7 On-Road Assistance & Care',
    description: 'Ride with peace of mind. Instant emergency SOS, accident insurance, and dedicated partner support.',
    icon: ShieldCheck,
    iconBg: 'bg-purple-100 text-purple-900 border-purple-300',
    iconColor: 'text-purple-900',
    bgGradient: 'from-purple-50/90 via-purple-50/30 to-white',
    borderColor: 'border-purple-200/80',
  },
];

export const AuthView: React.FC<AuthViewProps> = ({ onSuccessLogin, onOpenSupport }) => {
  const {
    loginWithPhone,
    verifyOtp,
    sendRealOtp,
    verifyRealOtp,
    partner,
    isAdminPortalOpen,
    setIsAdminPortalOpen,
  } = useAuth();
  const [viewState, setViewState] = useState<'LOGIN' | 'OTP' | 'REGISTRATION' | 'STATUS_SCREEN'>(() => {
    try {
      const saved = localStorage.getItem('feedo_delivery_auth_view');
      if (saved === 'LOGIN') return 'LOGIN';
      if (saved === 'STATUS_SCREEN') return 'STATUS_SCREEN';
      if (saved === 'REGISTRATION') return 'REGISTRATION';
    } catch {}
    return 'REGISTRATION';
  });

  useEffect(() => {
    try {
      if (viewState === 'REGISTRATION' || viewState === 'LOGIN' || viewState === 'STATUS_SCREEN') {
        localStorage.setItem('feedo_delivery_auth_view', viewState);
      } else {
        localStorage.removeItem('feedo_delivery_auth_view');
      }
    } catch {}
  }, [viewState]);
  const [phone, setPhone] = useState<string>('');
  const [otp, setOtp] = useState<string>('');
  const [otpInfoMessage, setOtpInfoMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [unregisteredError, setUnregisteredError] = useState<string>('');
  const [blockedStatus, setBlockedStatus] = useState<AccountStatus>('APPROVED');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // OTP Resend Cooldown Timer
  const [resendCooldown, setResendCooldown] = useState<number>(30);
  const [canResend, setCanResend] = useState<boolean>(false);

  // 5-Banner Carousel State & Touch/Drag handlers
  const [activeBannerIndex, setActiveBannerIndex] = useState<number>(0);
  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);

  // Auto-play carousel every 4.5 seconds if not hovered/interacting
  useEffect(() => {
    if (viewState !== 'LOGIN' || isHovered) return;
    const interval = setInterval(() => {
      setActiveBannerIndex((prev) => (prev + 1) % FIVE_LOGIN_BANNERS.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [viewState, isHovered]);

  // Resend OTP countdown timer
  useEffect(() => {
    if (viewState !== 'OTP') return;
    setResendCooldown(30);
    setCanResend(false);

    const timer = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setCanResend(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [viewState]);

  useEffect(() => {
    const handleGoogleUser = async (gUser: GoogleOAuthUser | null) => {
      if (!gUser) return;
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
            role: 'DELIVERY_PARTNER',
          }),
        });
        const json = await res.json();
        const payload = json?.data ?? json;
        if (payload?.accessToken) {
          localStorage.setItem('feedo_delivery_token', payload.accessToken);
          if (payload.refreshToken) localStorage.setItem('feedo_delivery_refresh_token', payload.refreshToken);
          window.dispatchEvent(new Event('feedo-delivery-auth-changed'));
        }
        localStorage.setItem('feedo_delivery_google_user', JSON.stringify({ name: gUser.name, email: gUser.email }));

        if (payload?.partner) {
          await loginWithPhone(payload.partner.phone || '+91 9876543210');
          onSuccessLogin();
          return;
        }
        localStorage.setItem('feedo_delivery_reg_step', '2');
        setViewState('REGISTRATION');
      } catch {
        localStorage.setItem('feedo_delivery_google_user', JSON.stringify({ name: gUser.name, email: gUser.email }));
        localStorage.setItem('feedo_delivery_reg_step', '2');
        setViewState('REGISTRATION');
      }
    };

    consumeSupabaseGoogleCallback().then(handleGoogleUser);
    return registerGoogleCallbackListener(handleGoogleUser);
  }, []);

  // Automatically move delivery partner to Login page when Admin approves application
  useEffect(() => {
    if (viewState === 'STATUS_SCREEN' && partner.accountStatus === 'APPROVED') {
      if (partner.phone) {
        setPhone(partner.phone.replace(/\D/g, '').slice(-10));
      }
      setOtpInfoMessage('🎉 Application approved by Admin! Please sign in with your registered mobile number.');
      localStorage.setItem('feedo_delivery_auth_view', 'LOGIN');
      setViewState('LOGIN');
    } else if (viewState === 'STATUS_SCREEN' && (partner.accountStatus === 'REJECTED' || partner.accountStatus === 'SUSPENDED')) {
      setBlockedStatus(partner.accountStatus);
    }
  }, [viewState, partner.accountStatus, partner.phone]);

  // Carousel touch swipe handling
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchEndXRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartXRef.current === null || touchEndXRef.current === null) return;
    const distance = touchStartXRef.current - touchEndXRef.current;
    if (distance > 40) {
      // Swiped Left -> Next banner
      setActiveBannerIndex((prev) => (prev + 1) % FIVE_LOGIN_BANNERS.length);
    } else if (distance < -40) {
      // Swiped Right -> Previous banner
      setActiveBannerIndex((prev) => (prev - 1 + FIVE_LOGIN_BANNERS.length) % FIVE_LOGIN_BANNERS.length);
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  // Carousel mouse drag handling for desktop/browser
  const handleMouseDown = (e: React.MouseEvent) => {
    touchStartXRef.current = e.clientX;
    isDraggingRef.current = true;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    touchEndXRef.current = e.clientX;
  };

  const handleMouseUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (touchStartXRef.current !== null && touchEndXRef.current !== null) {
      const distance = touchStartXRef.current - touchEndXRef.current;
      if (distance > 40) {
        setActiveBannerIndex((prev) => (prev + 1) % FIVE_LOGIN_BANNERS.length);
      } else if (distance < -40) {
        setActiveBannerIndex((prev) => (prev - 1 + FIVE_LOGIN_BANNERS.length) % FIVE_LOGIN_BANNERS.length);
      }
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  // Validate mobile number: exactly 10 digits starting with 6, 7, 8, or 9
  const cleanPhone = phone.replace(/\D/g, '');
  const isValidMobile = cleanPhone.length === 10 && /^[6-9]\d{9}$/.test(cleanPhone);

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnregisteredError('');
    setError('');

    if (cleanPhone.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Please enter a valid Indian mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await sendRealOtp(cleanPhone, 'recaptcha-container');
      setIsSubmitting(false);

      if (!res.success) {
        if (res.message && res.message.toLowerCase().includes('not registered')) {
          setUnregisteredError(res.message);
        } else {
          setError(res.message || 'Failed to send OTP code. Please check your network and try again.');
        }
        return;
      }

      // Navigate to OTP verification screen
      setOtp('');
      setOtpInfoMessage(res.message || '');
      setViewState('OTP');
    } catch (err: any) {
      setIsSubmitting(false);
      setError(err.message || 'An error occurred while sending OTP.');
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length !== 6) {
      setError('Please enter the 6-digit OTP code.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const result = await verifyRealOtp(otp);
      setIsSubmitting(false);

      if (result.success && result.status === 'APPROVED') {
        onSuccessLogin();
      } else if (result.isUnregistered) {
        setUnregisteredError(result.message || 'Account not registered.');
        setViewState('LOGIN');
      } else if (result.message && !result.success && result.status === partner.accountStatus) {
        setError(result.message);
      } else {
        setBlockedStatus(result.status);
        setViewState('STATUS_SCREEN');
      }
    } catch (err: any) {
      setIsSubmitting(false);
      setError(err.message || 'Failed to verify OTP code.');
    }
  };

  const handleResendOtp = async () => {
    if (!canResend) return;
    setIsSubmitting(true);
    setError('');

    try {
      const res = await sendRealOtp(cleanPhone, 'recaptcha-container');
      setIsSubmitting(false);
      if (res.success) {
        setOtpInfoMessage(res.message || '');
        setResendCooldown(30);
        setCanResend(false);
      } else {
        setError(res.message || 'Failed to resend OTP.');
      }
    } catch (err: any) {
      setIsSubmitting(false);
      setError(err.message || 'Failed to resend OTP.');
    }
  };

  if (viewState === 'REGISTRATION') {
    return (
      <PartnerRegistrationWizard
        onBackToLogin={() => {
          localStorage.removeItem('feedo_delivery_auth_view');
          localStorage.removeItem('feedo_delivery_reg_step');
          localStorage.removeItem('feedo_delivery_reg_draft');
          setViewState('LOGIN');
        }}
        onCompletedRegistration={() => {
          localStorage.removeItem('feedo_delivery_reg_step');
          localStorage.removeItem('feedo_delivery_reg_draft');
          localStorage.setItem('feedo_delivery_auth_view', 'STATUS_SCREEN');
          setBlockedStatus('UNDER_REVIEW');
          setViewState('STATUS_SCREEN');
        }}
      />
    );
  }

  if (viewState === 'STATUS_SCREEN') {
    return (
      <ApplicationStatusScreens
        status={blockedStatus}
        applicationId={partner.applicationId || 'FD-APP-102938'}
        rejectionReason={(partner as any).rejectionReason}
        onBackToLogin={() => setViewState('LOGIN')}
        onOpenSupport={() => {
          if (onOpenSupport) onOpenSupport();
        }}
        onResumeRegistration={() => setViewState('REGISTRATION')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center p-3 sm:p-5 relative font-sans selection:bg-[#FACC15] selection:text-slate-950">
      {/* Background Subtle Warm Ambient Glow */}
      <div className="absolute top-10 left-1/2 transform -translate-x-1/2 w-80 sm:w-96 h-80 sm:h-96 bg-amber-300/15 rounded-full blur-3xl pointer-events-none" />

      {/* Main Container */}
      <div className="w-full max-w-md bg-white border border-slate-100 rounded-3xl p-5 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.06)] relative z-10 space-y-4">
        {/* ======================================================== */}
        {/* 1. Centered Feedo Logo & FEEDO DELIVERY PARTNER Text     */}
        {/* ======================================================== */}
        <div className="text-center pt-1">
          {/* Logo with transparent background (no black or white box) */}
          <div className="inline-block relative">
            <img
              src="/brand/feedo-logo.png"
              alt="Feedo Logo"
              className="w-20 h-20 sm:w-24 sm:h-24 object-contain mx-auto select-none pointer-events-none drop-shadow-[0_4px_16px_rgba(250,204,21,0.35)]"
            />
          </div>

          {/* App Name: FEEDO DELIVERY PARTNER */}
          <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight mt-2 flex items-center justify-center gap-1.5">
            <span>FEEDO</span>
            <span className="text-amber-800 font-black">DELIVERY PARTNER</span>
          </h1>

          <p className="text-[11px] text-slate-500 font-semibold mt-0.5">
            Drive Less • Deliver Smarter • Earn Clearly
          </p>
        </div>

        {/* ======================================================== */}
        {/* 2. Swipeable 5-Banner Carousel with Pagination Dots      */}
        {/* ======================================================== */}
        {viewState === 'LOGIN' && (
          <div
            className="space-y-2 select-none"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            {/* Carousel Frame */}
            <div
              className="relative w-full overflow-hidden rounded-2xl sm:rounded-3xl border shadow-xs"
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
            >
              {/* Slides Track */}
              <div
                className="flex transition-transform duration-300 ease-out"
                style={{ transform: `translateX(-${activeBannerIndex * 100}%)` }}
              >
                {FIVE_LOGIN_BANNERS.map((banner) => {
                  const Icon = banner.icon;
                  return (
                    <div
                      key={banner.id}
                      className={`min-w-full p-4 sm:p-5 bg-gradient-to-br ${banner.bgGradient} border ${banner.borderColor} rounded-2xl sm:rounded-3xl flex flex-col justify-between min-h-[140px]`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span
                            className={`inline-block text-[9px] font-black tracking-wider uppercase px-2.5 py-0.5 rounded-full border ${banner.badgeColor} ${banner.badgeTextColor} ${banner.badgeBorder}`}
                          >
                            {banner.badge}
                          </span>
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight leading-snug">
                            {banner.title}
                          </h3>
                        </div>

                        <div
                          className={`w-10 h-10 rounded-2xl border flex items-center justify-center flex-shrink-0 shadow-xs ${banner.iconBg}`}
                        >
                          <Icon size={20} className={banner.iconColor} />
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-600 leading-relaxed mt-2 line-clamp-2">
                        {banner.description}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Discrete Left / Right Arrow Chevrons */}
              <button
                type="button"
                onClick={() =>
                  setActiveBannerIndex(
                    (prev) => (prev - 1 + FIVE_LOGIN_BANNERS.length) % FIVE_LOGIN_BANNERS.length
                  )
                }
                className="absolute left-2 top-1/2 transform -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-slate-700 hover:text-slate-950 flex items-center justify-center shadow-sm border border-slate-200 transition-all cursor-pointer"
                aria-label="Previous Banner"
              >
                <ChevronLeft size={16} />
              </button>

              <button
                type="button"
                onClick={() => setActiveBannerIndex((prev) => (prev + 1) % FIVE_LOGIN_BANNERS.length)}
                className="absolute right-2 top-1/2 transform -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-slate-700 hover:text-slate-950 flex items-center justify-center shadow-sm border border-slate-200 transition-all cursor-pointer"
                aria-label="Next Banner"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Pagination Dots */}
            <div className="flex items-center justify-center gap-1.5 pt-0.5">
              {FIVE_LOGIN_BANNERS.map((banner, index) => (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => setActiveBannerIndex(index)}
                  className={`transition-all duration-300 cursor-pointer ${
                    activeBannerIndex === index
                      ? 'w-6 h-2 rounded-full bg-[#FACC15]'
                      : 'w-2 h-2 rounded-full bg-slate-300 hover:bg-slate-400'
                  }`}
                  aria-label={`Go to slide ${index + 1}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW A: GOOGLE SIGN-IN (No OTP)                          */}
        {/* ======================================================== */}
        {viewState === 'LOGIN' && (
          <div className="space-y-4 pt-1">
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-slate-700 text-center">
              Sign in with your Google account to go online or complete your basic partner details.
            </div>

            <button
              type="button"
              onClick={startSupabaseGoogleSignIn}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-950 font-black text-sm tracking-wide transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Continue with Google</span>
              <ArrowRight size={18} />
            </button>
          </div>
        )}

        {/* Persistent invisible reCAPTCHA container for Firebase Phone Authentication */}
        <div id="recaptcha-container" />
      </div>
    </div>
  );
};
