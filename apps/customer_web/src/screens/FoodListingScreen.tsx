import React, { useState } from 'react';
import { Restaurant, FoodType, MenuItem, Address } from '../types';
import { VegFilterSwitch } from '../components/restaurant/VegFilterSwitch';
import { useDietary } from '../context/DietaryContext';
import { RestaurantCard } from '../components/restaurant/RestaurantCard';
import { ServiceUnavailableView } from '../components/common/ServiceUnavailableView';
import { ArrowLeft, Search, SlidersHorizontal, Sparkles } from 'lucide-react';

interface FoodListingScreenProps {
  restaurants: Restaurant[];
  isAvailable?: boolean;
  currentAddress?: Address;
  selectedAddress?: Address;
  onChangeLocation?: () => void;
  onUseGpsLocation?: () => void;
  onSelectRestaurant: (id: string) => void;
  onBack: () => void;
}

const FOOD_SUBCATEGORIES = [
  'All',
  'Biryani',
  'Burger',
  'Pizza',
  'North Indian',
  'South Indian',
  'Chinese',
  'Fast Food',
  'Desserts',
  'Beverages'
];

export const FoodListingScreen: React.FC<FoodListingScreenProps> = ({
  restaurants,
  isAvailable = true,
  currentAddress,
  onChangeLocation = () => {},
  onUseGpsLocation = () => {},
  onSelectRestaurant,
  onBack,
  selectedAddress
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubcategory, setSelectedSubcategory] = useState('All');
  const { dietaryFilter, setDietaryFilter } = useDietary();

  // If no restaurants deliver to this location within 20 KM, display Service Unavailable screen
  if (restaurants.length === 0) {
    return (
      <div className="pb-28">
        <div className="flex items-center gap-3 py-3 border-b border-white/5 mb-4">
          <button
            onClick={onBack}
            aria-label="Back to home"
            className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-black text-white">Food Delivery</h1>
            <p className="text-xs text-feedo-muted">Area service status</p>
          </div>
        </div>

        <ServiceUnavailableView
          category="food"
          selectedAddress={selectedAddress}
          onChangeLocation={onChangeLocation}
        />
      </div>
    );
  }

  // Filter restaurants based on:
  // 1. Search Query
  // 2. Veg / Non-Veg conditions
  // 3. Subcategory
  const filteredRestaurants = restaurants.filter((r) => {
    // 1. Veg filter condition
    if (dietaryFilter === 'veg' && !r.hasVeg) return false;
    if (dietaryFilter === 'non-veg' && !r.hasNonVeg) return false;

    // 2. Subcategory filter
    if (selectedSubcategory !== 'All') {
      const hasCuisine = r.cuisine.some(
        (c: string) => c.toLowerCase() === selectedSubcategory.toLowerCase()
      );
      const hasMatchingDish = r.menu.some((m: MenuItem) => {
        if (dietaryFilter === 'veg' && m.type !== 'veg') return false;
        if (dietaryFilter === 'non-veg' && m.type !== 'non-veg') return false;
        return m.category.toLowerCase() === selectedSubcategory.toLowerCase();
      });
      if (!hasCuisine && !hasMatchingDish) return false;
    }

    // 3. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = r.name.toLowerCase().includes(q);
      const matchCuisine = r.cuisine.some((c: string) => c.toLowerCase().includes(q));
      const matchDishes = r.menu.some((d: MenuItem) => {
        if (dietaryFilter === 'veg' && d.type !== 'veg') return false;
        if (dietaryFilter === 'non-veg' && d.type !== 'non-veg') return false;
        return d.name.toLowerCase().includes(q);
      });
      if (!matchName && !matchCuisine && !matchDishes) return false;
    }

    return true;
  });

  return (
    <div className="pb-28">
      {/* Header Bar */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5 mb-4">
        <button
          onClick={onBack}
          aria-label="Back to home"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <span>Food Delivery</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-feedo-gold/20 text-feedo-gold font-bold">
              {filteredRestaurants.length} Restaurants within 20 KM
            </span>
          </h1>
          <p className="text-xs text-feedo-muted">Order from the finest restaurants & cloud kitchens</p>
        </div>
      </div>

      {/* Search Field */}
      <div className="relative mb-4">
        <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search restaurant, biryani, burger, pizza..."
          className="w-full bg-[#121217] border border-white/10 focus:border-feedo-gold/70 rounded-2xl pl-10 pr-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors"
        />
      </div>

      {/* Filters Row: Veg / Non-Veg Strict Switch (Conditions 1-4) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <span className="text-[11px] font-bold text-gray-400 block mb-1.5 uppercase tracking-wider">
            Dietary Preference
          </span>
          <VegFilterSwitch activeFilter={dietaryFilter} onChange={setDietaryFilter} />
        </div>

        {dietaryFilter !== 'all' && (
          <div className="text-xs text-feedo-gold font-semibold bg-feedo-gold/10 px-3 py-1.5 rounded-xl border border-feedo-gold/30">
            Showing only {dietaryFilter === 'veg' ? 'Vegetarian' : 'Non-Vegetarian'} options
          </div>
        )}
      </div>

      {/* Food Subcategory Tabs */}
      <div className="mb-6">
        <p className="text-xs uppercase tracking-wider font-bold text-gray-400 mb-2">
          What's your craving...?
        </p>

        <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar -mx-4 px-4">
          {FOOD_SUBCATEGORIES.map((sub) => {
            const isSelected = selectedSubcategory === sub;

            return (
              <button
                key={sub}
                onClick={() => setSelectedSubcategory(sub)}
                className={`flex-shrink-0 px-4 py-2 rounded-2xl text-xs font-bold transition-all ${
                  isSelected
                    ? 'bg-feedo-gold text-black shadow-gold-sm'
                    : 'bg-[#14141B] text-gray-300 hover:text-white border border-white/5 hover:border-white/20'
                }`}
              >
                {sub}
              </button>
            );
          })}
        </div>
      </div>

      {/* Restaurant List */}
      <div className="space-y-4">
        {filteredRestaurants.length > 0 ? (
          filteredRestaurants.map((restaurant) => (
            <RestaurantCard
              key={restaurant.id}
              restaurant={restaurant}
              onClick={() => onSelectRestaurant(restaurant.id)}
            />
          ))
        ) : (
          <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
            <SlidersHorizontal className="w-10 h-10 text-gray-500 mx-auto mb-3" />
            <h3 className="text-base font-bold text-white">Food items are currently unavailable in your area.</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
              Please check back soon or try adjusting your search filters.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedSubcategory('All');
                setDietaryFilter('all');
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-feedo-gold/15 text-feedo-gold text-xs font-bold border border-feedo-gold/40 hover:bg-feedo-gold hover:text-black transition-all"
            >
              Reset All Filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
