import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { coinService } from '../../services/coinService';
import { FeedoLogo } from './FeedoLogo';
import { FeedoCoinIcon } from './FeedoCoinIcon';
import { Bell, Search, X } from 'lucide-react';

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

  useEffect(() => {
    coinService.getWallet(user?.id || 'cust_default', user?.phone, user?.name).then((res) => {
      if (res?.wallet) {
        setCoinBalance(res.wallet.current_balance);
      }
    });

    const handleCoinsUpdate = (e: any) => {
      if (e.detail?.current_balance !== undefined) {
        setCoinBalance(e.detail.current_balance);
      }
    };

    window.addEventListener('feedo_coins_updated', handleCoinsUpdate);
    return () => {
      window.removeEventListener('feedo_coins_updated', handleCoinsUpdate);
    };
  }, [user]);

  return (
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

          {/* Feedo Coins & Rewards Icon */}
          <button
            onClick={() => onNavigate('coins-wallet')}
            title={`Feedo Coins & Rewards (${coinBalance} Coins) - Tap to open wallet`}
            aria-label="Feedo Coins Wallet"
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all border flex-shrink-0 ${
              currentScreen === 'coins-wallet'
                ? 'bg-feedo-gold/25 border-feedo-gold shadow-gold-sm'
                : 'bg-white/5 hover:bg-white/10 border-white/10 hover:border-feedo-gold/50'
            }`}
          >
            <FeedoCoinIcon className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>
        </div>
      </div>
    </header>
  );
};
