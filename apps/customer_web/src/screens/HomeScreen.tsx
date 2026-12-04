import React from 'react';
import { PromoBannerCarousel } from '../components/home/PromoBannerCarousel';
import { CategorySelector } from '../components/home/CategorySelector';
import { TopRestaurants } from '../components/home/TopRestaurants';
import { Restaurant, MartProduct, MeatProduct, MainCategory, Address } from '../types';
import { LocationAvailabilityResult } from '../services/availabilityService';
import { ServiceUnavailableView } from '../components/common/ServiceUnavailableView';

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
