import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AccountStatus } from '../../types';
import { ApplicationStatusScreens } from './ApplicationStatusScreens';
import { PartnerRegistrationWizard } from './PartnerRegistrationWizard';
import { startSupabaseGoogleSignIn, consumeSupabaseGoogleCallback, registerGoogleCallbackListener, hasPendingGoogleCallbackInUrl, GoogleOAuthUser } from '../../utils/supabaseGoogleAuth';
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
      const hasGoogleSession =
        Boolean(localStorage.getItem('feedo_delivery_google_user')) ||
        Boolean(localStorage.getItem('feedo_delivery_token'));
      if (saved === 'STATUS_SCREEN') return 'STATUS_SCREEN';
      if (saved === 'REGISTRATION' && hasGoogleSession) return 'REGISTRATION';
      if (saved === 'LOGIN') return 'LOGIN';
    } catch {}
    return 'LOGIN';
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
  const [blockedStatus, setBlockedStatus] = useState<AccountStatus>('UNDER_REVIEW');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isCompletingGoogleLogin, setIsCompletingGoogleLogin] = useState<boolean>(() =>
    hasPendingGoogleCallbackInUrl(),
  );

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
      if (!gUser) {
        setIsCompletingGoogleLogin(false);
        return;
      }
      setIsCompletingGoogleLogin(true);
      setError('');
      try {
        const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
        const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
        const isCapacitorLocal = isHttps && (host === 'localhost' || host === '127.0.0.1');
        const apiBase =
          (import.meta as any)?.env?.VITE_API_BASE_URL ||
          (isCapacitorLocal
            ? 'https://feedo-core-api.onrender.com/api/v1'
            : isHttps
              ? `${window.location.origin}/api/v1`
              : `http://${host}:4000/api/v1`);
        const res = await fetch(`${apiBase}/auth/google-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idToken: gUser.accessToken,
            email: gUser.email,
            fullName: gUser.name,
            role: 'DELIVERY_PARTNER',
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.message || 'Google sign-in verification failed.');
        }
        const payload = json?.data ?? json;
        const nextKey = (payload?.user?.email || gUser.email || '').trim().toLowerCase();
        const prevKey = (localStorage.getItem('feedo_delivery_active_account_key') || '').trim().toLowerCase();
        if (prevKey && nextKey && prevKey !== nextKey) {
          [
            'feedo_partner_auth',
            'feedo_delivery_reg_step',
            'feedo_delivery_reg_draft',
            'feedo_delivery_history',
            'feedo_delivery_online_status',
            'feedo_delivery_reject_count',
            'feedo_delivery_reject_date',
          ].forEach((k) => {
            try { localStorage.removeItem(k); } catch {}
          });
          window.dispatchEvent(new Event('feedo-delivery-account-reset'));
        }
        if (nextKey) {
          localStorage.setItem('feedo_delivery_active_account_key', nextKey);
        }

        if (payload?.accessToken) {
          localStorage.setItem('feedo_delivery_token', payload.accessToken);
          if (payload.refreshToken) localStorage.setItem('feedo_delivery_refresh_token', payload.refreshToken);
          window.dispatchEvent(new Event('feedo-delivery-auth-changed'));
        }
        localStorage.setItem('feedo_delivery_google_user', JSON.stringify({ name: gUser.name, email: gUser.email }));

        if (payload?.partner) {
          const pStatus = String(payload.partner.accountStatus || payload.partner.status || '').toUpperCase();
          const isApprovedPartner = payload.partner.isApproved === true || pStatus === 'APPROVED';
          if (isApprovedPartner) {
            try {
              const map = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
              delete map[nextKey];
              localStorage.setItem('feedo_delivery_submitted_emails', JSON.stringify(map));
            } catch {}
            localStorage.removeItem('feedo_delivery_auth_view');
            localStorage.setItem('feedo_partner_auth', 'true');
            window.dispatchEvent(
              new CustomEvent('feedo-delivery-session-approved', {
                detail: { email: nextKey, name: gUser.name, partner: payload.partner },
              })
            );
            onSuccessLogin();
            return;
          }
          setBlockedStatus(pStatus === 'REJECTED' ? 'REJECTED' : pStatus === 'SUSPENDED' ? 'SUSPENDED' : 'UNDER_REVIEW');
          localStorage.setItem('feedo_delivery_auth_view', 'STATUS_SCREEN');
          setViewState('STATUS_SCREEN');
          return;
        }
        try {
          const map = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
          if (nextKey && map[nextKey]) {
            setBlockedStatus(map[nextKey].status === 'REJECTED' ? 'REJECTED' : 'UNDER_REVIEW');
            localStorage.setItem('feedo_delivery_auth_view', 'STATUS_SCREEN');
            setViewState('STATUS_SCREEN');
            return;
          }
        } catch {}
        localStorage.setItem('feedo_delivery_reg_step', '2');
        setViewState('REGISTRATION');
        setIsCompletingGoogleLogin(false);
      } catch (err: any) {
        setError(err?.message || 'Google Sign-In failed. Please try again.');
        setIsCompletingGoogleLogin(false);
      }
    };

    consumeSupabaseGoogleCallback().then(handleGoogleUser);
    return registerGoogleCallbackListener((user) => {
      setIsCompletingGoogleLogin(true);
      handleGoogleUser(user);
    });
  }, []);

  // Move delivery partner cleanly when live Admin approval / rejection event arrives
  useEffect(() => {
    const onApproved = () => {
      if (viewState === 'STATUS_SCREEN') {
        if (partner.phone) {
          setPhone(partner.phone.replace(/\D/g, '').slice(-10));
        }
        try {
          const gRaw = localStorage.getItem('feedo_delivery_google_user');
          const gEmail = (gRaw ? JSON.parse(gRaw)?.email : '') || localStorage.getItem('feedo_delivery_active_account_key') || '';
          const emailKey = String(gEmail).trim().toLowerCase();
          if (emailKey) {
            const map = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
            delete map[emailKey];
            localStorage.setItem('feedo_delivery_submitted_emails', JSON.stringify(map));
          }
        } catch {}
        onSuccessLogin();
      }
    };
    window.addEventListener('feedo-delivery-approved', onApproved);
    return () => window.removeEventListener('feedo-delivery-approved', onApproved);
  }, [viewState, partner.phone, onSuccessLogin]);

  useEffect(() => {
    if (viewState === 'STATUS_SCREEN' && (partner.accountStatus === 'REJECTED' || partner.accountStatus === 'SUSPENDED')) {
      setBlockedStatus(partner.accountStatus);
    }
  }, [viewState, partner.accountStatus]);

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
        onCompletedRegistration={(appId) => {
          try {
            const gRaw = localStorage.getItem('feedo_delivery_google_user');
            const gEmail = (gRaw ? JSON.parse(gRaw)?.email : '') || localStorage.getItem('feedo_delivery_active_account_key') || '';
            const emailKey = String(gEmail).trim().toLowerCase();
            if (emailKey) {
              const map = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
              map[emailKey] = { status: 'UNDER_REVIEW', applicationId: appId || partner.applicationId || '' };
              localStorage.setItem('feedo_delivery_submitted_emails', JSON.stringify(map));
            }
          } catch {}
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
    let savedAppId = '';
    try {
      const gRaw = localStorage.getItem('feedo_delivery_google_user');
      const gEmail = (gRaw ? JSON.parse(gRaw)?.email : '') || localStorage.getItem('feedo_delivery_active_account_key') || '';
      const emailKey = String(gEmail).trim().toLowerCase();
      if (emailKey) {
        const map = JSON.parse(localStorage.getItem('feedo_delivery_submitted_emails') || '{}');
        savedAppId = map[emailKey]?.applicationId || '';
      }
    } catch {}
    return (
      <ApplicationStatusScreens
        status={blockedStatus}
        applicationId={partner.applicationId || savedAppId || 'FD-APP-PENDING'}
        rejectionReason={(partner as any).rejectionReason}
        onBackToLogin={() => {
          localStorage.setItem('feedo_delivery_auth_view', 'LOGIN');
          setViewState('LOGIN');
        }}
        onOpenSupport={() => {
          if (onOpenSupport) onOpenSupport();
        }}
        onResumeRegistration={() => setViewState('REGISTRATION')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0A0D] flex flex-col justify-center items-center p-3 sm:p-4 pb-20 relative overflow-hidden">
      {isCompletingGoogleLogin && (
        <div className="fixed inset-0 z-[9999] bg-[#0A0A0D]/95 flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="w-10 h-10 border-4 border-[#D4AF37] border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-base font-extrabold text-[#D4AF37]">Completing Google Sign-In...</p>
          <p className="text-xs text-gray-300 mt-1">Verifying your partner account and loading your status.</p>
        </div>
      )}
      {/* Background Luxury Ambient Glow */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-96 h-96 bg-[#D4AF37]/10 rounded-full blur-[130px] pointer-events-none" />

      <div className="relative w-full max-w-xl bg-[#121218] border border-[#D4AF37]/30 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-5">
        {/* Top Branding Header (matches Customer Login Page) */}
        <div className="text-center">
          <div className="flex flex-col items-center justify-center gap-2">
            <img
              src="/brand/feedo-logo.png"
              alt="Feedo Logo"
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
            Delivery Partner Login &amp; Registration
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Sign in with Google to log in or register
          </p>
        </div>

        {/* Google Sign-In Box (matches Customer Login Page) */}
        <div className="space-y-4 py-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 text-center">
              {error}
            </div>
          )}
          {isCompletingGoogleLogin ? (
            <div className="p-6 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm font-extrabold text-[#D4AF37]">Completing Google Sign-In...</p>
              <p className="text-[11px] text-gray-300">Verifying your partner account and loading your status.</p>
            </div>
          ) : (
            <>
              <div className="p-4 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 text-center space-y-1.5">
                <p className="text-xs font-bold text-[#D4AF37]">Fast &amp; Secure Sign-In</p>
                <p className="text-[11px] text-gray-300">
                  Sign in with your Google account to go online or complete your basic partner details.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setIsCompletingGoogleLogin(true);
                  startSupabaseGoogleSignIn();
                }}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F0D060] to-[#B8860B] text-black font-black text-sm shadow-lg hover:opacity-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue with Google</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Persistent invisible reCAPTCHA container for Firebase Phone Authentication */}
        <div id="recaptcha-container" />
      </div>
    </div>
  );
};
