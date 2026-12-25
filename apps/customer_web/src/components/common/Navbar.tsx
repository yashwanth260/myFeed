import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { coinService, coinsToRupees } from '../../services/coinService';
import { CoinDailyEntry, FeedoCoinTransaction } from '../../types';
import { FeedoLogo } from './FeedoLogo';
import { FeedoCoinIcon } from './FeedoCoinIcon';
import { Bell, Clock, Search, Sparkles, X } from 'lucide-react';

interface NavbarProps {
  onNavigate: (screen: string, params?: any) => void;
  currentScreen: string;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onNavigate,
  currentScreen,
  searchQuery = '',
  onSearchChange,
}) => {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const [coinBalance, setCoinBalance] = useState<number>(0);
  const [coinsPerRupee, setCoinsPerRupee] = useState<number>(100);
  const [coinTransactions, setCoinTransactions] = useState<FeedoCoinTransaction[]>([]);
  const [dailyBreakdown, setDailyBreakdown] = useState<CoinDailyEntry[]>([]);
  const [nextExpiring, setNextExpiring] = useState<CoinDailyEntry | null>(null);
  const [isCoinsModalOpen, setIsCoinsModalOpen] = useState<boolean>(false);
  const [showCoinsGuide, setShowCoinsGuide] = useState<boolean>(false);

  const refreshCoinsWallet = useCallback(() => {
    coinService.getWallet(user?.id || 'cust_default', user?.phone, user?.name).then((res) => {
      if (res?.wallet) {
        setCoinBalance(res.wallet.current_balance);
      }
      if (res?.conversion_rate?.coins) {
        setCoinsPerRupee(res.conversion_rate.coins);
      }
      if (Array.isArray(res?.transactions)) {
        setCoinTransactions(res.transactions);
      }
      setDailyBreakdown(Array.isArray(res?.daily_breakdown) ? res.daily_breakdown : []);
      setNextExpiring(res?.next_expiring || null);
    });
  }, [user]);

  useEffect(() => {
    refreshCoinsWallet();

    const handleCoinsUpdate = (e: any) => {
      if (e.detail?.current_balance !== undefined) {
        setCoinBalance(e.detail.current_balance);
      }
      refreshCoinsWallet();
    };

    window.addEventListener('feedo_coins_updated', handleCoinsUpdate);
    return () => {
      window.removeEventListener('feedo_coins_updated', handleCoinsUpdate);
    };
  }, [refreshCoinsWallet]);

  // Close Feedo Coins modal on Android hardware back button or browser back
  useEffect(() => {
    if (!isCoinsModalOpen) return;
    let backHandle: { remove: () => Promise<void> } | null = null;
    try {
      window.history.pushState({ feedoCoinsModal: true }, '');
    } catch {}
    const onPop = () => setIsCoinsModalOpen(false);
    window.addEventListener('popstate', onPop);
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('backButton', () => {
        setIsCoinsModalOpen(false);
      }).then((h) => {
        backHandle = h;
      });
    }
    return () => {
      window.removeEventListener('popstate', onPop);
      backHandle?.remove().catch(() => {});
    };
  }, [isCoinsModalOpen]);

  return (
    <>
    <header className="sticky top-0 z-40 bg-[#0B0B0E]/95 backdrop-blur-md border-b border-white/5 transition-all pt-[env(safe-area-inset-top,0px)]">
      <div className="max-w-6xl mx-auto px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Feedo Logo + Feedo Text */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <FeedoLogo
            size="md"
            showTagline={false}
            onClick={() => onNavigate('home')}
          />
        </div>

        {/* Middle: Live Search Bar */}
        <div className="flex-1 min-w-0">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => {
                if (currentScreen !== 'explore') onNavigate('explore');
              }}
              onChange={(e) => {
                const val = e.target.value;
                onSearchChange?.(val);
                if (currentScreen !== 'explore') onNavigate('explore');
              }}
              placeholder="Search restaurants, mart, meat..."
              aria-label="Search restaurants, Mart, Meat, and Seafood"
              className="w-full h-9 sm:h-10 pl-8 sm:pl-9 pr-7 rounded-xl bg-white/5 hover:bg-white/10 focus:bg-white/10 border border-white/10 focus:border-feedo-gold/60 text-xs sm:text-sm text-white placeholder-gray-400 focus:outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange?.('')}
                aria-label="Clear search"
                className="absolute right-2 text-gray-400 hover:text-white p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Notification Bell & Coins Balance Pill */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          {/* Notification Bell */}
          <button
            onClick={() => onNavigate('notifications')}
            title="Notifications"
            className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-colors flex-shrink-0 ${
              currentScreen === 'notifications'
                ? 'bg-feedo-gold text-black'
                : 'bg-white/5 hover:bg-white/10 text-gray-300'
            }`}
          >
            <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center animate-pulse">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Feedo Coin Icon Button */}
          <button
            type="button"
            onClick={() => {
              refreshCoinsWallet();
              setShowCoinsGuide(false);
              setIsCoinsModalOpen(true);
            }}
            title={`Feedo Coins (${coinBalance})`}
            aria-label="Open Feedo Coins & Validity"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center transition-transform active:scale-95 flex-shrink-0 cursor-pointer"
          >
            <FeedoCoinIcon className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>
        </div>
      </div>
    </header>

      {/* Feedo Coins Gained & Validity Modal (portaled to body for true viewport centering) */}
      {isCoinsModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setIsCoinsModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#14141A] border border-feedo-gold/30 rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-amber-500/10 to-transparent">
              <div className="flex items-center gap-3">
                <FeedoCoinIcon className="w-10 h-10" />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Total coins</p>
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-2xl font-black text-white">{coinBalance}</h3>
                    <span className="text-xs font-bold text-feedo-gold">
                      (₹{coinsToRupees(coinBalance, coinsPerRupee)})
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCoinsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-gray-300 flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto space-y-5">
              {/* 1. Upcoming Expiry coins : */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-300">
                    Upcoming Expiry coins :
                  </h4>
                  {nextExpiring && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      Next: {nextExpiring.remaining}c in {nextExpiring.daysLeft}d
                    </span>
                  )}
                </div>

                {dailyBreakdown.length > 0 ? (
                  dailyBreakdown.map((entry) => {
                    const pct = entry.earnedTotal > 0 ? Math.min(100, Math.max(0, (entry.remaining / entry.earnedTotal) * 100)) : 0;
                    return (
                      <div key={entry.date} className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white">
                            {new Date(entry.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            entry.daysLeft <= 3 ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'
                          }`}>
                            Expires in {entry.daysLeft} {entry.daysLeft === 1 ? 'day' : 'days'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-gray-300">
                          <span>{entry.remaining} / {entry.earnedTotal} coins active</span>
                          <span className="font-bold text-feedo-gold">₹{entry.valueInr.toFixed(2)}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-feedo-gold" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                ) : (() => {
                  const upcomingTxs = coinTransactions.filter(
                    (t) => Number(t.coins || 0) > 0 && !t.is_expired && t.transaction_type !== 'REDEEMED_ORDER',
                  );
                  if (upcomingTxs.length === 0) {
                    return (
                      <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs text-gray-400">
                        No upcoming expiry coins. Order Food, Mart, or Meat to earn up to 50 coins!
                      </div>
                    );
                  }
                  return upcomingTxs.map((tx) => {
                    const daysLeft = tx.days_remaining ?? 15;
                    const expDateText = tx.expires_at
                      ? new Date(tx.expires_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                      : '';
                    return (
                      <div
                        key={tx.id}
                        className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-bold text-white truncate">
                            {tx.description || 'Feedo Order Reward'}
                          </p>
                          <div className="flex items-center gap-1.5 text-[11px] text-amber-300 font-semibold">
                            <Clock className="w-3 h-3 text-feedo-gold flex-shrink-0" />
                            <span>Expires in {daysLeft} {daysLeft === 1 ? 'day' : 'days'}</span>
                            {expDateText && <span className="text-gray-500 font-normal">• {expDateText}</span>}
                          </div>
                        </div>
                        <span className="text-sm font-black text-feedo-gold flex-shrink-0">+{tx.coins}</span>
                      </div>
                    );
                  });
                })()}
              </div>

              {/* 2. Expired coins : */}
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <h4 className="text-xs font-black uppercase tracking-wider text-rose-300">
                  Expired coins :
                </h4>
                {(() => {
                  const expiredTxs = coinTransactions.filter((t) => t.is_expired);
                  if (expiredTxs.length === 0) {
                    return (
                      <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between text-xs text-gray-400">
                        <span>No expired coins</span>
                        <span className="font-bold text-gray-300">0 coins</span>
                      </div>
                    );
                  }
                  return expiredTxs.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3.5 rounded-2xl bg-rose-500/5 border border-rose-500/20 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-bold text-gray-200 truncate">
                          {tx.description || 'Expired Coin Batch'}
                        </p>
                        <p className="text-[11px] text-rose-400 font-semibold">Expired after 15 days</p>
                      </div>
                      <span className="text-sm font-black text-rose-400 flex-shrink-0">{tx.coins}</span>
                    </div>
                  ));
                })()}
              </div>
            </div>

            {/* Bottom Footer with About : button on bottom-right */}
            <div className="px-5 py-3.5 bg-white/5 border-t border-white/10 space-y-3">
              {showCoinsGuide && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-500/10 via-white/5 to-transparent border border-feedo-gold/25 space-y-2 text-left">
                  <p className="text-[11px] font-black uppercase tracking-wider text-feedo-gold">
                    About Feedo Coins &amp; Expiry Rules
                  </p>
                  <ul className="space-y-1.5 text-[11px] text-gray-300 leading-relaxed">
                    <li>
                      <strong className="text-white">• How You Earn:</strong> Every delivered Food, Feedo Mart (Groceries), or Feedo Meat order rewards up to <strong className="text-feedo-gold">50 varying coins</strong>.
                    </li>
                    <li>
                      <strong className="text-white">• 15-Day Per-Order Expiry:</strong> Each order&apos;s gained coins remain valid for <strong className="text-amber-300">15 days</strong> from the exact day earned — today&apos;s coins expire 15 days from today, tomorrow&apos;s expire 15 days from tomorrow, and so on.
                    </li>
                    <li>
                      <strong className="text-white">• Automatic Expiry &amp; FIFO Use:</strong> At checkout, your oldest expiring coins are always used first (FIFO). Any unused coins older than 15 days automatically move to <strong>Expired coins</strong>.
                    </li>
                    <li>
                      <strong className="text-white">• Conversion Value:</strong> <strong className="text-feedo-gold">{coinsPerRupee} Feedo Coins = ₹1</strong> instant discount on orders.
                    </li>
                  </ul>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIsCoinsModalOpen(false)}
                  className="px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => setShowCoinsGuide((v) => !v)}
                  className="px-4 py-1.5 rounded-full bg-feedo-gold/15 hover:bg-feedo-gold/25 border border-feedo-gold/40 text-xs font-extrabold text-feedo-gold cursor-pointer"
                >
                  {showCoinsGuide ? 'About : Hide ▲' : 'About :'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};
