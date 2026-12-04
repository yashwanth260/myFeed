import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { coinService } from '../../services/coinService';
import { FeedoLogo } from './FeedoLogo';
import { LocationModal } from './LocationModal';
import { MapPin, ChevronDown, Bell, Search, User, Coins, Sparkles } from 'lucide-react';

interface NavbarProps {
  onNavigate: (screen: string, params?: any) => void;
  currentScreen: string;
  onOpenLocationModal?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onNavigate, currentScreen, onOpenLocationModal }) => {
  const { selectedAddress, user } = useAuth();
  const { unreadCount } = useNotifications();
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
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

  const handleLocationClick = () => {
    if (onOpenLocationModal) {
      onOpenLocationModal();
    } else {
      setIsLocationModalOpen(true);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#0B0B0E]/90 backdrop-blur-md border-b border-white/5 transition-all pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-4 py-2 sm:py-3 flex items-center justify-between gap-1.5 sm:gap-3">
          
          {/* Left: Feedo Logo */}
          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <FeedoLogo
              size="md"
              showTagline={false}
              onClick={() => onNavigate('home')}
            />
          </div>

          {/* Middle: Delivery Location Picker */}
          <button
            onClick={handleLocationClick}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-left transition-all min-w-0 flex-1 max-w-[130px] xs:max-w-[170px] sm:max-w-xs cursor-pointer group"
          >
            <div className="w-5 h-5 rounded-full bg-feedo-gold/20 flex items-center justify-center text-feedo-gold flex-shrink-0 group-hover:bg-feedo-gold/30">
              <MapPin className="w-3 h-3 text-feedo-gold" />
            </div>
            <div className="truncate min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-feedo-gold font-bold uppercase tracking-wider">
                  Deliver to
                </span>
                <ChevronDown className="w-3 h-3 text-feedo-gold flex-shrink-0" />
              </div>
              <p className="text-xs font-semibold text-white truncate leading-tight">
                {selectedAddress ? `${selectedAddress.street}, ${selectedAddress.city}` : 'Select Location'}
              </p>
            </div>
          </button>

          {/* Right: Actions (Feedo Coins, Search, Notification, Profile) */}
          <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            {/* Feedo Coins & Rewards Badge */}
            <button
              onClick={() => onNavigate('coins-wallet')}
              title={`Feedo Coins & Rewards (${coinBalance} Coins) - Tap to open wallet`}
              className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl flex items-center gap-1 sm:gap-1.5 transition-all border flex-shrink-0 ${
                currentScreen === 'coins-wallet'
                  ? 'bg-feedo-gold text-black border-feedo-gold font-black shadow-gold-sm'
                  : 'bg-feedo-gold/10 hover:bg-feedo-gold/20 text-feedo-gold border-feedo-gold/30 hover:border-feedo-gold/60'
              }`}
            >
              <div
                className={`w-4 h-4 sm:w-5 sm:h-5 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  currentScreen === 'coins-wallet'
                    ? 'bg-black text-feedo-gold'
                    : 'bg-gold-gradient text-black shadow-gold-sm'
                }`}
              >
                <Coins className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current" />
              </div>
              <div className="flex items-baseline gap-0.5">
                <span
                  className={`text-[11px] sm:text-xs font-black tracking-tight ${
                    currentScreen === 'coins-wallet' ? 'text-black' : 'text-feedo-gold'
                  }`}
                >
                  {coinBalance}
                </span>
                <span
                  className={`text-[9px] sm:text-[10px] font-bold ${
                    currentScreen === 'coins-wallet' ? 'text-black/75' : 'text-feedo-gold/80'
                  }`}
                >
                  c
                </span>
              </div>
            </button>

            {/* Search Icon */}
            <button
              onClick={() => onNavigate('explore')}
              title="Search food, groceries & meat"
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-colors flex-shrink-0 ${
                currentScreen === 'explore'
                  ? 'bg-feedo-gold text-black'
                  : 'bg-white/5 hover:bg-white/10 text-gray-300'
              }`}
            >
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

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

            {/* Profile Avatar */}
            <button
              onClick={() => onNavigate('profile')}
              title="Customer Profile"
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl overflow-hidden border transition-all flex items-center justify-center flex-shrink-0 ${
                currentScreen === 'profile'
                  ? 'border-feedo-gold shadow-gold-sm'
                  : 'border-white/10 hover:border-feedo-gold/50'
              }`}
            >
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-white/5 flex items-center justify-center text-gray-400">
                  <User className="w-4 h-4" />
                </div>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Internal fallback Location Picker Modal */}
      {!onOpenLocationModal && (
        <LocationModal
          isOpen={isLocationModalOpen}
          onClose={() => setIsLocationModalOpen(false)}
        />
      )}
    </>
  );
};
