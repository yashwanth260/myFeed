import React, { useState } from 'react';
import { Address } from '../../types';
import { MapPin, Navigation, ArrowLeft, Sparkles, Store, ShoppingBag, Drumstick, Utensils } from 'lucide-react';

interface CategoryUnavailableViewProps {
  category: 'food' | 'feedomart' | 'meat' | string;
  categoryTitle: string;
  currentAddress?: Address;
  onChangeLocation: () => void;
  onUseGpsLocation?: () => void;
  onBack: () => void;
}

export const CategoryUnavailableView: React.FC<CategoryUnavailableViewProps> = ({
  category,
  categoryTitle,
  currentAddress,
  onChangeLocation,
  onUseGpsLocation,
  onBack
}) => {
  const [isLocating, setIsLocating] = useState(false);

  const getCategoryDetails = () => {
    switch (category) {
      case 'food':
        return {
          icon: <Utensils className="w-8 h-8 text-feedo-gold" />,
          accentColor: 'feedo-gold',
          mainMessage: 'Currently, Food Delivery is not available in your area.',
          supportingMessage: 'Coming Soon! We are onboarding top restaurants and cloud kitchens within 20 KM of your location. Stay tuned!',
          badgeText: 'FOOD COMING SOON'
        };
      case 'feedomart':
        return {
          icon: <ShoppingBag className="w-8 h-8 text-emerald-400" />,
          accentColor: 'emerald-400',
          mainMessage: 'Currently, FEEDOMART 10-Minute Delivery is not available in your area.',
          supportingMessage: 'Coming Soon! We are setting up high-speed Feedomart dark stores within 20 KM of your location for instant groceries and dairy. Stay tuned!',
          badgeText: 'FEEDOMART COMING SOON'
        };
      case 'meat':
        return {
          icon: <Drumstick className="w-8 h-8 text-rose-400" />,
          accentColor: 'rose-400',
          mainMessage: 'Currently, Prime Meat & Seafood delivery is not available in your area.',
          supportingMessage: 'Coming Soon! We are establishing certified cold-chain fresh butchery hubs within 20 KM of your location. Stay tuned!',
          badgeText: 'MEAT & SEAFOOD COMING SOON'
        };
      default:
        return {
          icon: <Store className="w-8 h-8 text-feedo-gold" />,
          accentColor: 'feedo-gold',
          mainMessage: `Currently, ${categoryTitle} services are not available in your area.`,
          supportingMessage: 'Coming Soon! We are actively expanding FEEDO delivery hubs to your neighborhood. Stay tuned!',
          badgeText: 'SERVICE COMING SOON'
        };
    }
  };

  const details = getCategoryDetails();

  const handleGpsClick = async () => {
    if (!onUseGpsLocation) return;
    setIsLocating(true);
    try {
      await onUseGpsLocation();
    } finally {
      setIsLocating(false);
    }
  };

  return (
    <div className="pb-28">
      {/* Top Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5 mb-6">
        <button
          onClick={onBack}
          aria-label="Back to previous screen"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white">{categoryTitle}</h1>
          <p className="text-xs text-feedo-muted">Service Zone Availability</p>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex flex-col items-center justify-center py-10 px-4 text-center bg-feedo-card rounded-3xl border border-white/10 max-w-lg mx-auto">
        {/* COMING SOON BADGE */}
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-black tracking-wider uppercase mb-5 text-feedo-gold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{details.badgeText}</span>
        </div>

        {/* Category Icon Illustration */}
        <div className="w-20 h-20 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center mb-5 shadow-inner">
          {details.icon}
        </div>

        {/* Main Message */}
        <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight max-w-sm">
          {details.mainMessage}
        </h2>

        {/* Supporting Message */}
        <p className="text-xs text-gray-400 mt-2 max-w-sm leading-relaxed">
          {details.supportingMessage}
        </p>

        {/* Selected Location Notice */}
        {currentAddress && (
          <div className="mt-5 w-full p-3 rounded-xl bg-black/40 border border-white/5 text-left flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-feedo-gold shrink-0" />
            <div className="truncate flex-1">
              <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                Current Delivery Address
              </p>
              <p className="text-xs text-white truncate font-medium">
                {currentAddress.street}, {currentAddress.city}
              </p>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 w-full space-y-2">
          <button
            onClick={onChangeLocation}
            className="w-full py-2.5 px-4 rounded-xl bg-feedo-gold text-black font-extrabold text-xs shadow-gold-sm hover:opacity-95 transition-all flex items-center justify-center gap-2"
          >
            <MapPin className="w-3.5 h-3.5 fill-black text-black" />
            <span>Change Delivery Location</span>
          </button>

          {onUseGpsLocation && (
            <button
              onClick={handleGpsClick}
              disabled={isLocating}
              className="w-full py-2 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 font-semibold text-xs border border-white/10 transition-all flex items-center justify-center gap-2"
            >
              <Navigation className={`w-3.5 h-3.5 text-feedo-gold ${isLocating ? 'animate-spin' : ''}`} />
              <span>{isLocating ? 'Detecting GPS...' : 'Use Current GPS Location'}</span>
            </button>
          )}

          <button
            onClick={onBack}
            className="w-full py-2 px-4 text-xs font-semibold text-gray-400 hover:text-white transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    </div>
  );
};

