import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { referralService } from '../services/referralService';
import { ReferralProfileResponse } from '../types';
import {
  ArrowLeft,
  Gift,
  Copy,
  Check,
  Share2,
  Users,
  CheckCircle2,
  Clock,
  Sparkles,
  ShieldCheck,
  Package,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  MessageCircle
} from 'lucide-react';

interface ReferEarnScreenProps {
  onBack: () => void;
  onExploreFood?: () => void;
}

export const ReferEarnScreen: React.FC<ReferEarnScreenProps> = ({ onBack, onExploreFood }) => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ReferralProfileResponse | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationToast, setSimulationToast] = useState('');

  const loadData = async () => {
    if (user) {
      const data = await referralService.getProfile(user.id, user.phone, user.name);
      setProfile(data);
    }
  };

  useEffect(() => {
    loadData();

    const handleUpdate = (e: any) => {
      if (e.detail) {
        setProfile(e.detail);
      }
    };

    window.addEventListener('feedo_referrals_updated', handleUpdate);
    return () => window.removeEventListener('feedo_referrals_updated', handleUpdate);
  }, [user]);

  const handleCopyCode = async () => {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.referral_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Fallback
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    }
  };

  const handleCopyLink = async () => {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.referral_link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleNativeShare = async () => {
    if (!profile) return;
    const shareText = `Hey! Order food, grocery essentials & fresh meat on Feedo with ₹0 delivery charges! Use my referral code: ${profile.referral_code} or sign up here: ${profile.referral_link}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Feedo – Free Delivery on Your 1st Order!',
          text: shareText,
          url: profile.referral_link
        });
        return;
      } catch {}
    }
    // Fallback: Copy link
    handleCopyLink();
  };

  const handleWhatsAppShare = () => {
    if (!profile) return;
    const text = encodeURIComponent(
      `Hey! Order food, groceries & prime meat on Feedo with ₹0 delivery fee! Use my referral code *${profile.referral_code}* or tap here to join: ${profile.referral_link}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleSimulateCompletedReferral = () => {
    if (!user) return;
    setIsSimulating(true);
    const updated = referralService.simulateFriendCompletedReferral(
      user.id,
      'Vikram Reddy',
      '+91 98444 55667'
    );
    setProfile(updated);
    setIsSimulating(false);
    setSimulationToast('🎉 Vikram completed their first order! You earned 1 FREE DELIVERY reward!');
    setTimeout(() => setSimulationToast(''), 5000);
  };

  return (
    <div className="pb-32 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5">
        <button
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <span>Refer & Earn Free Delivery</span>
            <Sparkles className="w-4 h-4 text-feedo-gold" />
          </h1>
          <p className="text-xs text-feedo-muted">Invite friends & get 1 FREE delivery on every referral</p>
        </div>
      </div>

      {/* Simulation Feedback Toast */}
      {simulationToast && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-2 shadow-lg animate-bounce">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{simulationToast}</span>
        </div>
      )}

      {/* 1. Earned Reward Banner (Exact Requirement) */}
      {profile && profile.available_referral_rewards > 0 && (
        <div className="p-4 rounded-3xl bg-gradient-to-r from-feedo-gold/25 via-feedo-gold/15 to-transparent border-2 border-feedo-gold/60 shadow-gold-glow flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gold-gradient flex items-center justify-center text-black flex-shrink-0 shadow-gold-sm">
            <Gift className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-feedo-gold leading-tight">
              Congratulations! You earned {profile.available_referral_rewards} FREE DELIVERY through Feedo Referral.
            </h3>
            <p className="text-xs text-gray-300 mt-1">
              Your referral free delivery reward is available and will automatically apply as <strong className="text-white">REFERRAL REWARD – FREE DELIVERY</strong> at checkout.
            </p>
          </div>
        </div>
      )}

      {/* 2. First-Order Free Delivery Status Banner */}
      {profile && profile.first_order_free_delivery_eligible && !profile.first_order_free_delivery_used && (
        <div className="p-3.5 rounded-2xl bg-feedo-gold/10 border border-feedo-gold/30 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-feedo-gold animate-ping" />
            <span className="font-extrabold text-feedo-gold uppercase tracking-wider text-[11px]">
              First Order – Free Delivery Active
            </span>
          </div>
          <span className="text-[10px] bg-feedo-gold text-black font-black px-2 py-0.5 rounded-full">
            ₹0 Delivery
          </span>
        </div>
      )}

      {/* 3. Hero Referral Invite Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#241c0a] via-feedo-card to-feedo-card border border-feedo-gold/40 p-5 shadow-gold-sm">
        <div className="absolute top-0 right-0 -mr-8 -mt-8 w-40 h-40 bg-feedo-gold/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-center gap-3 mb-3">
          <div className="w-12 h-12 rounded-2xl bg-gold-gradient flex items-center justify-center text-black shadow-gold-sm">
            <Gift className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-black tracking-widest text-feedo-gold">
              Double Benefit Referral
            </span>
            <h2 className="text-lg font-black text-white">Give Free Delivery, Get Free Delivery</h2>
          </div>
        </div>

        <p className="text-xs text-gray-300 leading-relaxed mb-4">
          Share your referral code with friends. They receive <strong className="text-feedo-gold">FREE DELIVERY</strong> on their 1st order. When their order is delivered, you unlock <strong className="text-feedo-gold">1 FREE DELIVERY reward</strong>!
        </p>

        {/* My Referral Code Box */}
        <div className="bg-black/50 border border-feedo-gold/30 rounded-2xl p-3.5 mb-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold">My Referral Code</p>
            <p className="text-lg font-black text-feedo-gold font-mono tracking-wider">
              {profile?.referral_code || 'FDO-HARSHA-3210'}
            </p>
          </div>

          <button
            onClick={handleCopyCode}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              copiedCode
                ? 'bg-emerald-500 text-black'
                : 'bg-feedo-gold hover:bg-yellow-400 text-black shadow-gold-sm'
            }`}
          >
            {copiedCode ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>

        {/* Share Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={handleWhatsAppShare}
            className="py-3 rounded-2xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/40 text-[#25D366] font-bold text-xs flex items-center justify-center gap-2 transition-all"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Share WhatsApp</span>
          </button>

          <button
            onClick={handleNativeShare}
            className="py-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4 text-feedo-gold" />}
            <span>{copiedLink ? 'Link Copied!' : 'Share Referral Link'}</span>
          </button>
        </div>
      </div>

      {/* 4. Referral Metrics Grid (All 5 Required Stats) */}
      <div>
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2.5">
          Referral Performance & Rewards
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {/* Total Referrals */}
          <div className="bg-feedo-card border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">Total Referrals</span>
              <Users className="w-4 h-4 text-feedo-gold" />
            </div>
            <p className="text-xl font-black text-white">{profile?.total_referrals_count ?? 0}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">Friends invited</p>
          </div>

          {/* Successful Referrals */}
          <div className="bg-feedo-card border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">Successful Referrals</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-xl font-black text-emerald-400">{profile?.successful_referrals_count ?? 0}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">Orders completed</p>
          </div>

          {/* Pending Referrals */}
          <div className="bg-feedo-card border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">Pending Referrals</span>
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-xl font-black text-amber-400">{profile?.pending_referrals_count ?? 0}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">Awaiting first order</p>
          </div>

          {/* Available Free Delivery Rewards */}
          <div className="bg-feedo-card border-2 border-feedo-gold/50 rounded-2xl p-3.5 col-span-2 sm:col-span-1 shadow-gold-sm">
            <div className="flex items-center justify-between text-feedo-gold mb-1">
              <span className="text-[11px] font-bold">Available Free Deliveries</span>
              <Gift className="w-4 h-4 text-feedo-gold" />
            </div>
            <p className="text-2xl font-black text-feedo-gold">{profile?.available_referral_rewards ?? 0}</p>
            <span className="inline-block mt-0.5 text-[9px] bg-feedo-gold/20 text-feedo-gold px-1.5 py-0.2 rounded-full font-bold uppercase tracking-wider">
              Ready to Use
            </span>
          </div>

          {/* Used Rewards */}
          <div className="bg-feedo-card border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">Used Rewards</span>
              <Package className="w-4 h-4 text-gray-400" />
            </div>
            <p className="text-xl font-black text-gray-300">{profile?.used_referral_rewards ?? 0}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">Redeemed on orders</p>
          </div>

          {/* Priority Status Card */}
          <div className="bg-feedo-card border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">Billing Priority</span>
              <TrendingUp className="w-4 h-4 text-feedo-gold" />
            </div>
            <p className="text-xs font-black text-feedo-gold">
              {profile && profile.first_order_free_delivery_eligible && !profile.first_order_free_delivery_used
                ? '1. First Order'
                : (profile?.available_referral_rewards ?? 0) > 0
                ? '2. Referral Reward'
                : '3. Standard Rules'}
            </p>
            <p className="text-[10px] text-gray-500 mt-0.5">Auto-applied at checkout</p>
          </div>
        </div>
      </div>

      {/* 5. How It Works Step-by-Step */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 space-y-3">
        <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider pb-2 border-b border-white/10">
          How Referral Free Delivery Works
        </h3>

        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-full bg-feedo-gold text-black text-xs font-black flex items-center justify-center flex-shrink-0 mt-0.5">
              1
            </div>
            <div>
              <p className="text-xs font-bold text-white">Share Your Referral Code</p>
              <p className="text-[11px] text-gray-400">Share your link or code via WhatsApp, SMS or social media.</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-full bg-feedo-gold text-black text-xs font-black flex items-center justify-center flex-shrink-0 mt-0.5">
              2
            </div>
            <div>
              <p className="text-xs font-bold text-white">Friend Registers on Feedo</p>
              <p className="text-[11px] text-gray-400">Your friend signs up using your code and gets ₹0 delivery on their 1st order.</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-full bg-feedo-gold text-black text-xs font-black flex items-center justify-center flex-shrink-0 mt-0.5">
              3
            </div>
            <div>
              <p className="text-xs font-bold text-white">Friend Completes 1st Order</p>
              <p className="text-[11px] text-gray-400">When the order is successfully delivered, your referral qualifies.</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-full bg-feedo-gold text-black text-xs font-black flex items-center justify-center flex-shrink-0 mt-0.5">
              4
            </div>
            <div>
              <p className="text-xs font-bold text-feedo-gold">You Earn 1 FREE DELIVERY Reward</p>
              <p className="text-[11px] text-gray-400">Use your free delivery on any Food, Meat, or Feedo Mart order!</p>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Referral Activity History */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider">
            Referred Friends ({profile?.referrals_list?.length || 0})
          </h3>
          <span className="text-[10px] text-feedo-gold font-bold">Live Status</span>
        </div>

        {profile?.referrals_list && profile.referrals_list.length > 0 ? (
          <div className="divide-y divide-white/5">
            {profile.referrals_list.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-white">
                    {item.referee_name || 'Referred Friend'}
                  </p>
                  <p className="text-[10px] text-gray-400">
                    {item.referee_phone || 'Verified mobile'} • {new Date(item.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="text-right">
                  {item.status === 'COMPLETED' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3" />
                      Reward Issued (+1 Free Delivery)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400 bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 rounded-full">
                      <Clock className="w-3 h-3" />
                      Pending 1st Order
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-400 py-3 text-center">
            No friends referred yet. Share your code above to earn free deliveries!
          </p>
        )}
      </div>

      {/* 8. Feedo Promise Message (Strict Requirement) */}
      <div className="p-3.5 rounded-2xl bg-feedo-gold/10 border border-feedo-gold/25 flex items-center justify-center text-center shadow-sm">
        <p className="text-xs font-bold text-feedo-gold">
          Feedo Promise ❤️ No Platform Fee. No Packaging Fee. No Hidden Charges.
        </p>
      </div>
    </div>
  );
};

