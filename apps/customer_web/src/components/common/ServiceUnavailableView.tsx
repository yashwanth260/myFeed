import React, { useState } from 'react';
import { Address } from '../../types';
import { useNotifications } from '../../context/NotificationContext';
import { AvailabilityService } from '../../services/availabilityService';
import {
  MapPin,
  Bell,
  CheckCircle2,
  Clock,
  Compass,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Sparkles,
  ShoppingBag,
  UtensilsCrossed,
  Fish,
  Flame
} from 'lucide-react';

interface ServiceUnavailableViewProps {
  category?: 'all' | 'food' | 'feedomart' | 'meat' | 'seafood';
  selectedAddress?: Address;
  onChangeLocation: () => void;
  onRetry?: () => void;
  isError?: boolean;
  errorMessage?: string;
}

export const ServiceUnavailableView: React.FC<ServiceUnavailableViewProps> = ({
  category = 'all',
  selectedAddress,
  onChangeLocation,
  onRetry,
  isError = false,
  errorMessage
}) => {
  const { addNotification } = useNotifications();
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [notifyByPush, setNotifyByPush] = useState(true);
  const [notifyBySms, setNotifyBySms] = useState(true);

  const handleNotifyMe = () => {
    setIsSubscribing(true);
    setTimeout(() => {
      setIsSubscribing(false);
      setIsSubscribed(true);

      const targetLabel =
        category === 'all'
          ? 'all FEEDO services'
          : category === 'food'
          ? 'Food & Restaurant'
          : category === 'feedomart'
          ? 'FEEDOMART Groceries'
          : category === 'meat'
          ? 'Prime Meat'
          : 'Fresh Seafood';

      const locationLabel = selectedAddress
        ? `${selectedAddress.street}, ${selectedAddress.city}`
        : 'your area';

      // 1. Save subscription to localStorage via AvailabilityService
      if (selectedAddress) {
        AvailabilityService.subscribeNotification(
          category,
          selectedAddress,
          selectedAddress.phone
        );
      }

      // 2. Dispatch high-priority confirmation into NotificationContext
      addNotification({
        title: `Launch Alert Subscribed (${category.toUpperCase()})`,
        message: `Thank you! We will notify you as soon as FEEDO launches in your area (${notifyByPush ? 'Push' : ''}${notifyByPush && notifyBySms ? ' & ' : ''}${notifyBySms ? 'SMS' : ''}).`,
        type: 'system'
      });
    }, 500);
  };

  // Titles and descriptions based on category
  const getTitles = () => {
    if (category === 'all') {
      return {
        heading: 'FEEDO services are currently unavailable in your area.',
        statusLabel: 'Coming Soon!',
        description: 'We are working hard to bring FEEDO to your location. Stay tuned!'
      };
    }
    if (category === 'food') {
      return {
        heading: 'FEEDO Food services are currently unavailable in your area.',
        statusLabel: 'Coming Soon!',
        description: 'We are working hard to bring FEEDO to your location. Stay tuned!'
      };
    }
    if (category === 'feedomart') {
      return {
        heading: 'FEEDOMART services are currently unavailable in your area.',
        statusLabel: 'Coming Soon!',
        description: 'We are working hard to bring FEEDO to your location. Stay tuned!'
      };
    }
    if (category === 'meat') {
      return {
        heading: 'FEEDO Meat services are currently unavailable in your area.',
        statusLabel: 'Coming Soon!',
        description: 'We are working hard to bring FEEDO to your location. Stay tuned!'
      };
    }
    // Seafood
    return {
      heading: 'FEEDO Seafood services are currently unavailable in your area.',
      statusLabel: 'Coming Soon!',
      description: 'We are working hard to bring FEEDO to your location. Stay tuned!'
    };
  };

  const { heading, statusLabel, description } = getTitles();

  const getCategoryIcon = () => {
    if (category === 'food') return <UtensilsCrossed className="w-8 h-8 text-feedo-gold" />;
    if (category === 'feedomart') return <ShoppingBag className="w-8 h-8 text-emerald-400" />;
    if (category === 'meat') return <Flame className="w-8 h-8 text-rose-400" />;
    if (category === 'seafood') return <Fish className="w-8 h-8 text-cyan-400" />;
    return <Sparkles className="w-8 h-8 text-feedo-gold" />;
  };

  if (isError) {
    return (
      <div className="py-12 px-4 max-w-lg mx-auto text-center space-y-5 animate-in fade-in">
        <div className="w-16 h-16 rounded-3xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto text-red-400">
          <AlertCircle className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-lg font-black text-white">Connection Error</h2>
          <p className="text-xs text-gray-400 mt-1.5 max-w-xs mx-auto">
            {errorMessage || 'Unable to verify service availability. Please check your internet connection and try again.'}
          </p>
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-5 py-3 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-sm hover:opacity-95 transition-all inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry Availability Check</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="py-8 sm:py-12 px-4 max-w-md mx-auto text-center space-y-6 animate-in fade-in duration-300">
      {/* 1. Status Pill Badge */}
      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-feedo-gold/15 border border-feedo-gold/40 text-feedo-gold text-xs font-black tracking-widest uppercase shadow-gold-sm">
        <span className="w-2 h-2 rounded-full bg-feedo-gold animate-ping" />
        <span>{statusLabel}</span>
      </div>

      {/* 2. Friendly Illustration Graphic */}
      <div className="relative mx-auto w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center">
        {/* Radar concentric rings */}
        <div className="absolute inset-0 rounded-full border border-feedo-gold/20 animate-pulse" />
        <div className="absolute inset-4 rounded-full border border-feedo-gold/30" />
        <div className="absolute inset-8 rounded-full bg-gradient-to-b from-[#14141E] to-[#0A0A0D] border border-feedo-gold/40 shadow-2xl flex items-center justify-center" />
        
        {/* Category Centerpiece Emblem */}
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center shadow-lg">
            {getCategoryIcon()}
          </div>
          <div className="mt-1 flex items-center gap-1 text-[10px] text-feedo-gold font-mono font-bold">
            <Clock className="w-3 h-3" />
            <span>EXPANDING SOON</span>
          </div>
        </div>
      </div>

      {/* 3. Main Headings & Descriptions */}
      <div className="space-y-2">
        <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
          {heading}
        </h2>
        <p className="text-xs sm:text-sm text-gray-300 leading-relaxed max-w-sm mx-auto font-medium">
          {description}
        </p>
        {category !== 'all' && (
          <p className="text-xs text-feedo-gold font-semibold pt-1">
            No items available in this area.
          </p>
        )}
      </div>

      {/* 4. Selected Location Pill */}
      {selectedAddress && (
        <div className="p-3.5 rounded-2xl bg-[#14141C] border border-white/10 text-left flex items-start gap-3 shadow-sm">
          <div className="w-8 h-8 rounded-xl bg-white/5 text-feedo-gold flex items-center justify-center flex-shrink-0 mt-0.5">
            <MapPin className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                Selected Location
              </span>
              <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/10 text-gray-300 font-semibold">
                {selectedAddress.type}
              </span>
            </div>
            <p className="text-xs font-bold text-white truncate mt-0.5">
              {selectedAddress.flatNumber}, {selectedAddress.street}
            </p>
            <p className="text-[11px] text-gray-400 truncate">
              {selectedAddress.city} – {selectedAddress.pincode}
            </p>
          </div>
        </div>
      )}

      {/* 5. Alert Preferences (SMS & Push Notification Options) */}
      <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 flex items-center justify-between text-xs">
        <span className="text-gray-400 font-medium">Alert channels:</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNotifyByPush(!notifyByPush)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border ${
              notifyByPush
                ? 'bg-feedo-gold/15 text-feedo-gold border-feedo-gold/40'
                : 'bg-white/5 text-gray-400 border-white/5 line-through opacity-60'
            }`}
          >
            Push Alerts
          </button>
          <button
            type="button"
            onClick={() => setNotifyBySms(!notifyBySms)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border ${
              notifyBySms
                ? 'bg-feedo-gold/15 text-feedo-gold border-feedo-gold/40'
                : 'bg-white/5 text-gray-400 border-white/5 line-through opacity-60'
            }`}
          >
            SMS Alerts
          </button>
        </div>
      </div>

      {/* 6. Action Buttons: Change Location & Notify Me */}
      <div className="space-y-2.5 pt-1">
        {/* Change Location Button */}
        <button
          onClick={onChangeLocation}
          className="w-full py-3.5 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs sm:text-sm shadow-gold-sm hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          <MapPin className="w-4 h-4 fill-black text-black" />
          <span>Change Location</span>
        </button>

        {/* Notify Me Button */}
        {!isSubscribed ? (
          <button
            onClick={handleNotifyMe}
            disabled={isSubscribing}
            className="w-full py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 hover:text-white font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            {isSubscribing ? (
              <RefreshCw className="w-4 h-4 animate-spin text-feedo-gold" />
            ) : (
              <>
                <Bell className="w-4 h-4 text-feedo-gold" />
                <span>Notify Me</span>
              </>
            )}
          </button>
        ) : (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-start gap-2 text-left animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-400" />
            <div>
              <p className="font-bold">Thank you! We will notify you as soon as FEEDO launches in your area.</p>
              <p className="text-[11px] text-emerald-300/80 mt-0.5">
                Alerts enabled via {notifyByPush ? 'Push Notification' : ''}{notifyByPush && notifyBySms ? ' & ' : ''}{notifyBySms ? 'SMS' : ''}.
              </p>
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-gray-500 max-w-xs mx-auto">
        FEEDO only shows active, verified sellers within our strict 20 KM fresh-delivery radius.
      </p>
    </div>
  );
};
