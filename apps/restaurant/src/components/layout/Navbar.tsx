import React from 'react';
import { useApp } from '../../context/AppContext';
import {
  Bell,
  Menu,
  Volume2,
  VolumeX,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const {
    restaurant,
    toggleOnlineStatus,
    notifications,
    setIsNotificationsOpen,
    setScreen,
    currentUserRole,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
    isAudioUnlocked,
    unlockAudio,
    testOrderSound,
    showToast,
  } = useApp();

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#EAE4D3] shadow-xs select-none">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Left: Mobile Drawer Trigger + Brand / Restaurant Info */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              id="hamburger-nav-btn"
              onClick={() => setIsMobileDrawerOpen(!isMobileDrawerOpen)}
              title={isMobileDrawerOpen ? "Close Menu" : "Open Menu"}
              className="lg:hidden p-2 text-[#1A1A1A] hover:text-[#B8860B] rounded-xl hover:bg-[#F8F5EC] border border-[#EAE4D3] transition-colors cursor-pointer shrink-0"
              aria-label="Navigation Menu"
            >
              <Menu className="w-5 h-5 text-[#1A1A1A]" />
            </button>

            {/* Brand Logo (visible on mobile where sidebar is hidden) */}
            <div
              className="flex items-center gap-2 cursor-pointer shrink-0 lg:hidden"
              onClick={() => setScreen('dashboard')}
              title="FEEDO Dashboard"
            >
              <img
                src="/feedo-logo.png"
                alt="FEEDO"
                className="w-8 h-8 object-contain shrink-0"
              />
              <span className="text-lg font-black tracking-tight text-[#1A1A1A] font-heading hidden xs:inline">
                FEEDO
              </span>
            </div>

            {/* Restaurant Info & Live Badge */}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xs sm:text-sm font-bold text-[#1A1A1A] leading-tight truncate">
                  {restaurant.restaurantName || 'Lucky Family Restaurant'}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-bold bg-[#F8F5EC] text-[#B8860B] border border-[#EAE4D3] px-2 py-0.5 rounded-full shrink-0">
                  ★ {restaurant.rating}
                </span>
              </div>
              <p className="text-[10px] text-[#8C8C8C] truncate hidden sm:block">
                {restaurant.address}
              </p>
            </div>
          </div>

          {/* Right: Store Online/Offline Toggle + Audio Toggle + Notifications + Profile */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Live Store Open / Closed Switch */}
            <button
              type="button"
              onClick={toggleOnlineStatus}
              title={restaurant.isOnline ? 'Store is OPEN - Tap to Close Store' : 'Store is CLOSED - Tap to Open Store'}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer border shadow-2xs select-none active:scale-95 ${
                restaurant.isOnline
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                  : 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${restaurant.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span className="whitespace-nowrap">{restaurant.isOnline ? 'Store Open' : 'Store Closed'}</span>
            </button>

            {/* Compact Sound Alert Toggle */}
            <button
              type="button"
              onClick={async () => {
                if (!isAudioUnlocked) {
                  await unlockAudio();
                  showToast('🔔 Audio alerts enabled', 'success');
                } else {
                  testOrderSound();
                  showToast('🔔 Test sound played', 'info');
                }
              }}
              title={isAudioUnlocked ? "Sound Alerts Active (Click to test chime)" : "Sound Muted (Click to enable)"}
              className={`p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                isAudioUnlocked
                  ? 'bg-[#F8F5EC] text-[#B8860B] border-[#EAE4D3] hover:bg-amber-100'
                  : 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100'
              }`}
            >
              {isAudioUnlocked ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Notifications Bell */}
            <button
              onClick={() => setIsNotificationsOpen(true)}
              title="Notifications"
              className="relative p-2 text-[#5C5C5C] hover:text-[#1A1A1A] rounded-xl hover:bg-[#F8F5EC] border border-[#EAE4D3] transition-colors cursor-pointer shrink-0"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-bold text-white shadow-2xs">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Profile Avatar */}
            <button
              onClick={() => setScreen('profile')}
              title="Restaurant Profile"
              className="flex items-center gap-2 p-1 rounded-xl hover:bg-[#F8F5EC] transition-colors border border-[#EAE4D3] cursor-pointer shrink-0"
            >
              <img
                src={restaurant.logoUrl || "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=100&q=80"}
                alt="Store Logo"
                className="w-7 h-7 rounded-lg object-cover border border-[#EAE4D3]"
              />
              <span className="hidden md:inline text-xs font-bold text-[#1A1A1A] pr-1.5 truncate max-w-[90px]">
                {currentUserRole}
              </span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
