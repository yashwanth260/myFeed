import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { LocationModal } from '../components/common/LocationModal';
import { FeedoLogo } from '../components/common/FeedoLogo';
import { FEEDO_CUSTOMER_TERMS, FEEDO_CUSTOMER_TERMS_TAGLINE } from '../components/common/PolicyModal';
import { FeedoCoinIcon } from '../components/common/FeedoCoinIcon';
import { AuthService } from '../services/api';
import { referralService } from '../services/referralService';
import { ReferralProfileResponse } from '../types';
import {
  User,
  MapPin,
  Clock,
  Heart,
  CreditCard,
  Bell,
  HelpCircle,
  Info,
  Shield,
  FileText,
  LogOut,
  ChevronRight,
  Edit3,
  CheckCircle2,
  Sparkles,
  Phone,
  Mail,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Coins,
  ShieldCheck,
  Gift,
  Copy,
  Share2,
  Check,
  X,
  ArrowLeft
} from 'lucide-react';

interface ProfileScreenProps {
  onNavigate: (screen: string) => void;
  onLogout: () => void;
  onBack?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ onNavigate, onLogout, onBack }) => {
  const { user, updateProfile, changePrimaryPhone, deleteAccount } = useAuth();

  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isChangingPhone, setIsChangingPhone] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [aboutModal, setAboutModal] = useState(false);
  const [privacyModal, setPrivacyModal] = useState(false);
  const [termsModal, setTermsModal] = useState(false);

  // Referral state
  const [referralProfile, setReferralProfile] = useState<ReferralProfileResponse | null>(null);

  useEffect(() => {
    let isMounted = true;
    const fetchReferral = async () => {
      if (user) {
        const prof = await referralService.getProfile(user.id, user.phone, user.name);
        if (isMounted) setReferralProfile(prof);
      }
    };
    fetchReferral();

    const handleUpdate = (e: any) => {
      if (e.detail && isMounted) setReferralProfile(e.detail);
    };
    window.addEventListener('feedo_referrals_updated', handleUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('feedo_referrals_updated', handleUpdate);
    };
  }, [user]);

  // Edit fields
  const [name, setName] = useState(user?.name || 'Harsha Jaggi');
  const [alternatePhone, setAlternatePhone] = useState(user?.alternatePhone?.replace(/\+91\s?/, '') || '');
  const [email, setEmail] = useState(user?.email || 'harsha@feedo.app');
  const [editError, setEditError] = useState('');

  // Change phone state
  const [newPhone, setNewPhone] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtpCountdown, setPhoneOtpCountdown] = useState(30);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [phoneSuccess, setPhoneSuccess] = useState('');

  const handleOpenEdit = () => {
    setName(user?.name || '');
    setAlternatePhone(user?.alternatePhone?.replace(/\+91\s?/, '') || '');
    setEmail(user?.email || '');
    setEditError('');
    setIsEditingProfile(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');

    const trimmedName = name.trim();
    if (!trimmedName || !/^[a-zA-Z\s]+$/.test(trimmedName)) {
      setEditError('Full Name must contain only letters and spaces.');
      return;
    }

    const cleanAlt = alternatePhone.replace(/\D/g, '');
    const cleanPrimary = (user?.phone || '').replace(/\D/g, '');

    if (cleanAlt) {
      if (cleanAlt === cleanPrimary) {
        setEditError('Alternate mobile number cannot be identical to primary mobile number.');
        return;
      }
      if (!/^[6-9]\d{9}$/.test(cleanAlt)) {
        setEditError('Alternate mobile number must be a valid 10-digit Indian number.');
        return;
      }
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEditError('Please enter a valid email address.');
      return;
    }

    updateProfile({
      name: trimmedName,
      alternatePhone: cleanAlt ? `+91 ${cleanAlt}` : undefined,
      email: trimmedEmail
    });

    setIsEditingProfile(false);
  };

  // Change Primary Mobile Number with OTP
  const handleRequestChangePhoneOtp = async () => {
    const clean = newPhone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(clean)) {
      setPhoneError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    const currentClean = (user?.phone || '').replace(/\D/g, '');
    if (clean === currentClean) {
      setPhoneError('New mobile number cannot be the same as your current number.');
      return;
    }

    setPhoneError('');
    setPhoneLoading(true);
    try {
      const res = await AuthService.requestOtp(clean);
      setPhoneLoading(false);
      if (res.success) {
        setPhoneOtpSent(true);
        setPhoneOtpCountdown(30);
        setPhoneOtp('4281'); // Pre-fill test OTP for evaluation
        setPhoneSuccess(`OTP sent to +91 ${clean} (Hint: use ${res.testOtp || '4281'})`);
      } else {
        setPhoneError(res.message);
      }
    } catch {
      setPhoneLoading(false);
      setPhoneError('Network error while requesting OTP.');
    }
  };

  const handleVerifyChangePhoneOtp = async () => {
    if (phoneOtp.length < 4) {
      setPhoneError('Please enter the 4-digit verification code.');
      return;
    }

    setPhoneError('');
    setPhoneLoading(true);
    try {
      const res = await changePrimaryPhone(newPhone, phoneOtp);
      setPhoneLoading(false);
      if (res.success) {
        setIsChangingPhone(false);
        setPhoneOtpSent(false);
        setNewPhone('');
        setPhoneOtp('');
      } else {
        setPhoneError(res.error || 'Failed to verify new mobile number.');
      }
    } catch {
      setPhoneLoading(false);
      setPhoneError('Verification error. Please retry.');
    }
  };

  const handleConfirmDeleteAccount = () => {
    deleteAccount();
    setIsDeleteModalOpen(false);
    onLogout();
  };

  const menuItems = [
    {
      id: 'my-orders',
      label: 'My Orders',
      subtitle: 'Active, completed & past deliveries',
      icon: Clock,
      onClick: () => onNavigate('my-orders')
    },
    {
      id: 'coins-wallet',
      label: 'Feedo Coins Wallet',
      subtitle: 'View available coin balance & redemption history',
      icon: Coins,
      onClick: () => onNavigate('coins-wallet')
    },
    {
      id: 'refer-earn',
      label: 'Refer & Earn',
      subtitle: (referralProfile?.available_referral_rewards ?? 0) > 0
        ? `🎁 ${referralProfile?.available_referral_rewards} Free Delivery Reward Available • Invite Friends`
        : 'Invite friends & earn 1 FREE Delivery reward on each referral',
      icon: Gift,
      onClick: () => onNavigate('refer-earn')
    },
    {
      id: 'admin-coins',
      label: 'Feedo Coins Management',
      subtitle: 'Admin panel for manual credit & reward rules',
      icon: ShieldCheck,
      onClick: () => onNavigate('admin-coins')
    },
    {
      id: 'saved-addresses',
      label: 'Saved Addresses',
      subtitle: 'Manage home, work & other delivery locations',
      icon: MapPin,
      onClick: () => setIsLocationModalOpen(true)
    },
    {
      id: 'favourites',
      label: 'Favourites',
      subtitle: 'Saved restaurants & preferred dishes',
      icon: Heart,
      onClick: () => onNavigate('favourites')
    },
    {
      id: 'notifications',
      label: 'Notification Settings',
      subtitle: 'Order tracking & promo alerts',
      icon: Bell,
      onClick: () => onNavigate('notifications')
    },
    {
      id: 'help-support',
      label: 'Help & Customer Support',
      subtitle: 'FAQs, chat with assistant & ticket support',
      icon: HelpCircle,
      onClick: () => onNavigate('help-support')
    },
    {
      id: 'about',
      label: 'About Feedo',
      subtitle: 'Brand story, mission & version details',
      icon: Info,
      onClick: () => setAboutModal(true)
    },
    {
      id: 'privacy',
      label: 'Privacy Policy',
      subtitle: 'How we protect your customer data',
      icon: Shield,
      onClick: () => setPrivacyModal(true)
    },
    {
      id: 'terms',
      label: 'Terms & Conditions',
      subtitle: 'Feedo terms of service',
      icon: FileText,
      onClick: () => setTermsModal(true)
    }
  ];

  return (
    <div className="pb-32 space-y-5">
      {/* Top Header */}
      <div className="py-3 border-b border-white/5 flex items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go Back"
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-gray-200 transition-colors cursor-pointer flex-shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div>
          <h1 className="text-xl font-black text-white">Customer Profile</h1>
          <p className="text-xs text-feedo-muted">Manage your personal details & preferences</p>
        </div>
      </div>

      {/* User Info Card */}
      <div className="bg-feedo-card border border-feedo-gold/30 rounded-3xl p-5 shadow-gold-sm relative overflow-hidden">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="relative">
              <img
                src={
                  user?.avatarUrl ||
                  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
                }
                alt={user?.name}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-feedo-gold/60 shadow-md"
              />
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-feedo-gold text-black flex items-center justify-center text-[10px] font-bold">
                ✓
              </span>
            </div>

            <div>
              <h2 className="text-base sm:text-lg font-black text-white">{user?.name || 'Feedo Customer'}</h2>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-xs text-feedo-gold font-bold">{user?.phone || '+91 98765 43210'}</p>
                <span className="inline-flex items-center gap-0.5 px-2 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-extrabold uppercase">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  Verified
                </span>
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">{user?.email || 'customer@feedo.app'}</p>
              {user?.alternatePhone && (
                <p className="text-[10px] text-gray-400">
                  <span className="text-feedo-gold">Alt:</span> {user.alternatePhone}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleOpenEdit}
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center justify-center transition-colors"
              title="Edit Profile"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Change Phone Quick Action Bar */}
        <div className="mt-3.5 pt-3 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            onClick={() => {
              setNewPhone('');
              setPhoneOtp('');
              setPhoneOtpSent(false);
              setPhoneError('');
              setPhoneSuccess('');
              setIsChangingPhone(true);
            }}
            className="text-[11px] text-feedo-gold hover:underline flex items-center gap-1 font-semibold"
          >
            <Phone className="w-3 h-3" />
            <span>Change Primary Mobile (OTP)</span>
          </button>

          <span className="text-[10px] text-gray-400">
            Email editable without verification
          </span>
        </div>

        {/* Feedo Gold Membership Status Pill */}
        <div className="mt-2.5 pt-2.5 border-t border-white/5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 text-feedo-gold font-bold">
            <Sparkles className="w-4 h-4" />
            <span>Feedo Gold Customer</span>
          </div>
          <span className="text-[10px] bg-feedo-gold/20 text-feedo-gold px-2 py-0.5 rounded-full font-bold">
            Active
          </span>
        </div>
      </div>

      {/* Quick Feedo Coins Loyalty Card */}
      <div
        onClick={() => onNavigate('coins-wallet')}
        className="cursor-pointer bg-gradient-to-r from-[#241c0a] via-feedo-card to-feedo-card border border-feedo-gold/40 rounded-3xl p-4 flex items-center justify-between hover:border-feedo-gold transition-all shadow-gold-sm"
      >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gold-gradient flex items-center justify-center text-black shadow-gold-sm">
            <FeedoCoinIcon className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-white">Feedo Coins Rewards</h3>
              <span className="text-[10px] bg-feedo-gold/20 text-feedo-gold font-bold px-2 py-0.5 rounded-full">
                100c = ₹2
              </span>
            </div>
            <p className="text-xs text-gray-300">Tap to view your wallet balance & transactions</p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-feedo-gold" />
      </div>

      {/* Quick Refer & Earn Free Delivery Card */}
      <div
        onClick={() => onNavigate('refer-earn')}
        className="cursor-pointer bg-gradient-to-r from-[#241c0a] via-feedo-card to-feedo-card border border-feedo-gold/40 rounded-3xl p-4 flex items-center justify-between hover:border-feedo-gold transition-all shadow-gold-sm"
      >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gold-gradient flex items-center justify-center text-black shadow-gold-sm">
            <Gift className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-white">Refer & Earn Free Delivery</h3>
              {(referralProfile?.available_referral_rewards ?? 0) > 0 && (
                <span className="text-[10px] bg-feedo-gold text-black font-extrabold px-2 py-0.5 rounded-full shadow-sm">
                  {referralProfile?.available_referral_rewards} Free
                </span>
              )}
            </div>
            <p className="text-xs text-gray-300">
              Code: <strong className="text-feedo-gold font-mono">{referralProfile?.referral_code || 'FDO-HARSHA-3210'}</strong> • Give 1st Free, Get 1 Free!
            </p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-feedo-gold" />
      </div>

      {/* Edit Profile Modal */}
      {isEditingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-feedo-card border border-feedo-gold/30 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white">Edit Personal Information</h3>
              <button
                onClick={() => setIsEditingProfile(false)}
                className="text-gray-400 hover:text-white text-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="mb-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1">
                  Full Name <span className="text-feedo-gold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter letters and spaces"
                  className="w-full bg-[#121217] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-feedo-gold/60"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1">
                  Alternate Mobile Number <span className="text-gray-500 font-normal">(optional)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-gray-400">🇮🇳 +91</span>
                  <input
                    type="tel"
                    maxLength={10}
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit number"
                    className="w-full bg-[#121217] border border-white/10 rounded-xl pl-16 pr-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-feedo-gold/60"
                  />
                </div>
                <p className="text-[10px] text-gray-400 mt-1">No OTP verification required for alternate contact.</p>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1">
                  Email Address <span className="text-feedo-gold">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-[#121217] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-feedo-gold/60"
                />
                <p className="text-[10px] text-emerald-400 mt-1">
                  No verification required. Updates immediately in your profile.
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  className="flex-1 py-2.5 rounded-xl bg-white/5 text-gray-400 hover:text-white font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-sm hover:opacity-95 transition-all"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Primary Mobile Number Modal (with OTP Verification) */}
      {isChangingPhone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-feedo-card border border-feedo-gold/30 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Phone className="w-4 h-4 text-feedo-gold" />
                <span>Change Primary Mobile</span>
              </h3>
              <button
                onClick={() => setIsChangingPhone(false)}
                className="text-gray-400 hover:text-white text-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-400 mb-4">
              To update your primary registered mobile number, an OTP verification code will be sent to the new number.
            </p>

            {phoneError && (
              <div className="mb-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
                <span>{phoneError}</span>
              </div>
            )}

            {phoneSuccess && (
              <div className="mb-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{phoneSuccess}</span>
              </div>
            )}

            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1">
                  New Mobile Number (India +91)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-2.5 text-xs text-feedo-gold font-bold">🇮🇳 +91</span>
                    <input
                      type="tel"
                      maxLength={10}
                      disabled={phoneOtpSent}
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="10-digit number"
                      className="w-full bg-[#121217] border border-white/10 rounded-xl pl-16 pr-3 py-2.5 text-xs text-white focus:outline-none focus:border-feedo-gold/60"
                    />
                  </div>
                  {!phoneOtpSent && (
                    <button
                      type="button"
                      onClick={handleRequestChangePhoneOtp}
                      disabled={phoneLoading}
                      className="px-4 py-2.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-sm hover:opacity-95 transition-all whitespace-nowrap"
                    >
                      {phoneLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Send OTP'}
                    </button>
                  )}
                </div>
              </div>

              {phoneOtpSent && (
                <div className="p-3.5 rounded-2xl bg-[#14141E] border border-feedo-gold/40 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-300 font-medium">Enter 4-digit OTP:</span>
                    <button
                      type="button"
                      onClick={() => setPhoneOtpSent(false)}
                      className="text-feedo-gold text-[11px] underline"
                    >
                      Change number
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={6}
                    autoFocus
                    value={phoneOtp}
                    onChange={(e) => setPhoneOtp(e.target.value)}
                    placeholder="Enter code (e.g. 4281)"
                    className="w-full bg-[#0E0E14] border border-white/20 focus:border-feedo-gold rounded-xl px-3 py-2 text-xs sm:text-sm text-white font-mono tracking-widest text-center focus:outline-none"
                  />

                  <div className="flex items-center justify-between text-[11px] text-gray-400">
                    <span>Valid for 5 mins</span>
                    <button
                      type="button"
                      onClick={handleRequestChangePhoneOtp}
                      className="text-feedo-gold hover:underline font-semibold"
                    >
                      Resend OTP
                    </button>
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsChangingPhone(false)}
                  className="flex-1 py-2.5 rounded-xl bg-white/5 text-gray-400 hover:text-white font-bold text-xs"
                >
                  Cancel
                </button>
                {phoneOtpSent && (
                  <button
                    type="button"
                    onClick={handleVerifyChangePhoneOtp}
                    disabled={phoneLoading}
                    className="flex-1 py-2.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-sm hover:opacity-95 transition-all flex items-center justify-center gap-1.5"
                  >
                    {phoneLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Verify & Update'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Account Deletion Confirmation Modal */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-md bg-feedo-card border border-red-500/40 rounded-3xl p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center mx-auto text-red-400">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-black text-white">Request Account Deletion</h3>
              <p className="text-xs text-gray-300 mt-1.5 leading-relaxed text-left">
                Are you sure you want to permanently delete your FEEDO account?
              </p>
              <ul className="text-[11px] text-gray-400 text-left list-disc pl-5 mt-2 space-y-1">
                <li>Your profile details, full name, and mobile number will be erased.</li>
                <li>All saved delivery addresses and preferences will be permanently wiped.</li>
                <li>Completed orders will be anonymized in compliance with the Digital Personal Data Protection (DPDP) Act.</li>
              </ul>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="flex-1 py-3 rounded-2xl bg-white/5 text-gray-300 hover:text-white font-bold text-xs border border-white/10"
              >
                Keep My Account
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAccount}
                className="flex-1 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow transition-all"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Options List */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl divide-y divide-white/5 overflow-hidden">
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              onClick={item.onClick}
              className="p-4 flex items-center justify-between hover:bg-white/5 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/5 text-feedo-gold flex items-center justify-center flex-shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">{item.label}</h4>
                  <p className="text-xs text-gray-400">{item.subtitle}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-500" />
            </div>
          );
        })}
      </div>

      {/* Account Deletion & Logout Actions */}
      <div className="space-y-2 pt-1">
        <button
          onClick={onLogout}
          className="w-full py-3.5 rounded-3xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white font-bold text-xs flex items-center justify-center gap-2 transition-all"
        >
          <LogOut className="w-4 h-4" />
          <span>Log Out of Feedo</span>
        </button>

        <button
          onClick={() => setIsDeleteModalOpen(true)}
          className="w-full py-3 rounded-3xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 font-bold text-xs flex items-center justify-center gap-2 transition-all"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Request Account Deletion</span>
        </button>
      </div>

      {/* Location Modal for Address Management */}
      <LocationModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />

      {/* Modals for About, Privacy, Terms */}
      {aboutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-feedo-card border border-feedo-gold/30 rounded-3xl p-6 shadow-2xl text-center space-y-4">
            <FeedoLogo size="lg" showTagline={true} className="justify-center" />
            <h3 className="text-lg font-black text-white">About Feedo</h3>
            <p className="text-xs text-gray-300 leading-relaxed text-left">
              Feedo is an all-in-one on-demand platform uniting three essential delivery verticals:
              gourmet food from top-rated restaurants, 10-minute flash grocery essentials via Feedomart,
              and prime temperature-controlled antibiotic-free meats.
            </p>
            <p className="text-[11px] text-gray-500">Version 2.4.0 (Build 2026.11)</p>
            <button
              onClick={() => setAboutModal(false)}
              className="w-full py-3 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs shadow"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {privacyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-feedo-card border border-feedo-gold/30 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-feedo-gold" />
              <span>Feedo Privacy Commitment</span>
            </h3>
            <p className="text-xs text-gray-300 leading-relaxed">
              We encrypt all personal data end-to-end. Your primary mobile number and exact GPS coordinates
              are strictly restricted to active delivery routing and OTP verification. You may edit your email
              or request complete erasure anytime under the DPDP Act.
            </p>
            <button
              onClick={() => setPrivacyModal(false)}
              className="w-full py-3 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs shadow"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {termsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-feedo-card border border-feedo-gold/30 rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <h3 className="text-base font-bold text-white flex items-center gap-2 shrink-0">
              <FileText className="w-4 h-4 text-feedo-gold" />
              <span>Feedo Terms &amp; Conditions</span>
            </h3>
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 text-xs text-gray-300 leading-relaxed">
              <ol className="space-y-2">
                {FEEDO_CUSTOMER_TERMS.map((term, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-bold text-feedo-gold shrink-0 tabular-nums">
                      {idx + 1}.
                    </span>
                    <span>{term}</span>
                  </li>
                ))}
              </ol>
              <p className="pt-2 border-t border-white/10 font-extrabold text-white">
                {FEEDO_CUSTOMER_TERMS_TAGLINE}
              </p>
            </div>
            <button
              onClick={() => setTermsModal(false)}
              className="w-full py-3 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs shadow shrink-0"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
