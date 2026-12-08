import React from 'react';
import { PromoBannerCarousel } from '../components/home/PromoBannerCarousel';
import { CategorySelector } from '../components/home/CategorySelector';
import { TopRestaurants } from '../components/home/TopRestaurants';
import { Restaurant, MartProduct, MeatProduct, MainCategory, Address } from '../types';
import { LocationAvailabilityResult } from '../services/availabilityService';
import { ServiceUnavailableView } from '../components/common/ServiceUnavailableView';
import { MapPin, ChevronDown } from 'lucide-react';

interface HomeScreenProps {
  restaurants: Restaurant[];
  martProducts: MartProduct[];
  meatProducts: MeatProduct[];
  onSelectCategory: (category: MainCategory) => void;
  onSelectRestaurant: (id: string) => void;
  onNavigate: (screen: string) => void;
  availability?: LocationAvailabilityResult;
  selectedAddress?: Address;
  onChangeLocation?: () => void;
  onRetryAvailability?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  restaurants,
  martProducts,
  meatProducts,
  onSelectCategory,
  onSelectRestaurant,
  onNavigate,
  availability,
  selectedAddress,
  onChangeLocation = () => {},
  onRetryAvailability
}) => {
  // 1. Connection error handling
  if (availability?.hasError) {
    return (
      <ServiceUnavailableView
        category="all"
        isError={true}
        errorMessage={availability.errorMessage}
        onRetry={onRetryAvailability}
        selectedAddress={selectedAddress}
        onChangeLocation={onChangeLocation}
      />
    );
  }

  // 2. Complete Service Unavailability (All 4 categories unavailable in this delivery area)
  if (availability?.isAllUnavailable) {
    return (
      <ServiceUnavailableView
        category="all"
        selectedAddress={selectedAddress}
        onChangeLocation={onChangeLocation}
      />
    );
  }

  const categoryAvailabilityMap = availability
    ? {
        food: availability.food.isAvailable,
        feedomart: availability.feedomart.isAvailable,
        meat: availability.meat.isAvailable,
        seafood: availability.seafood.isAvailable
      }
    : undefined;

  return (
    <div className="pb-28">
      {/* 0. Scrollable "Deliver to" Location Selector Card (above promo banners) */}
      <div className="pt-1 pb-3">
        <button
          type="button"
          onClick={onChangeLocation}
          className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#14141A] hover:bg-[#1A1A22] border border-white/10 transition-all text-left cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-feedo-gold/15 border border-feedo-gold/30 flex items-center justify-center text-feedo-gold flex-shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-feedo-gold">
                <span>Deliver to</span>
                <ChevronDown className="w-3 h-3" />
              </div>
              <p className="text-xs sm:text-sm font-bold text-white truncate">
                {selectedAddress
                  ? `${selectedAddress.areaLocality || selectedAddress.street || selectedAddress.city}, ${selectedAddress.city}`
                  : 'Devanahalli, Bengaluru'}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-feedo-gold/90 group-hover:text-feedo-gold flex-shrink-0">
            Change
          </span>
        </button>
      </div>

      {/* 1. Promotional Video / Image Banner Carousel */}
      <PromoBannerCarousel onSelectCategory={onSelectCategory} />

      {/* 2. Main Categories (FOOD, FEEDOMART, MEAT, SEA FOOD) with availability badges */}
      <CategorySelector
        onSelectCategory={onSelectCategory}
        availability={categoryAvailabilityMap}
      />

      {/* 3. Top Restaurants Horizontal Scroll (filtered within 20 KM) */}
      <TopRestaurants
        restaurants={restaurants}
        onSelectRestaurant={onSelectRestaurant}
        onViewAll={() => onSelectCategory('food')}
        onOpenLocationModal={onChangeLocation}
      />

      {/* 4. Brand Slogan Footer Artwork (Eat happy. Live hearty!) */}
      <footer className="pt-4 pb-16">
        <div className="w-64 sm:w-80">
          <img
            src="/images/eat-happy-live-hearty.jpg"
            alt="Eat happy. Live hearty! - ಊಟ ಮನಸ್ಸಿನ ಸಂತೋಷ, ಜೀವನ ಪೂರ್ಣತೆಯ ಆಸರೆ!"
            className="w-full h-auto object-contain select-none mix-blend-screen"
            loading="lazy"
          />
        </div>
      </footer>
    </div>
  );
};
