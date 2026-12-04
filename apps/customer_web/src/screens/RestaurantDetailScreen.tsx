import React, { useState } from 'react';
import { Restaurant, FoodType } from '../types';
import { DishCard } from '../components/restaurant/DishCard';
import { VegFilterSwitch } from '../components/restaurant/VegFilterSwitch';
import { useDietary } from '../context/DietaryContext';
import { useFavourites } from '../context/FavouritesContext';
import { ArrowLeft, Star, Clock, MapPin, Search, Heart, Sparkles, AlertCircle } from 'lucide-react';

interface RestaurantDetailScreenProps {
  restaurant: Restaurant;
  onBack: () => void;
  onViewCart: () => void;
}

export const RestaurantDetailScreen: React.FC<RestaurantDetailScreenProps> = ({
  restaurant,
  onBack,
  onViewCart
}) => {
  const { isRestaurantFavourite, toggleRestaurantFavourite } = useFavourites();
  const { dietaryFilter, setDietaryFilter } = useDietary();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const isFav = isRestaurantFavourite(restaurant.id);

  // Extract unique menu categories
  const categories = ['All', ...Array.from(new Set(restaurant.menu.map((m) => m.category)))];

  // Filter dishes by:
  // 1. Veg / Non-veg mutual exclusion
  // 2. Search query
  // 3. Category
  const filteredDishes = restaurant.menu.filter((dish) => {
    // 1. Veg filter
    if (dietaryFilter === 'veg' && dish.type !== 'veg') return false;
    if (dietaryFilter === 'non-veg' && dish.type !== 'non-veg') return false;

    // 2. Category filter
    if (selectedCategory !== 'All' && dish.category !== selectedCategory) return false;

    // 3. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return dish.name.toLowerCase().includes(q) || dish.description.toLowerCase().includes(q);
    }

    return true;
  });

  return (
    <div className="pb-32">
      {/* Back & Share Top Header */}
      <div className="flex items-center justify-between py-3 border-b border-white/5 mb-3">
        <button
          onClick={onBack}
          aria-label="Back to restaurants"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <button
          onClick={() => toggleRestaurantFavourite(restaurant.id)}
          aria-label="Toggle favourite"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-white transition-all hover:scale-105 active:scale-95"
        >
          <Heart
            className={`w-5 h-5 transition-colors ${
              isFav ? 'fill-rose-500 text-rose-500' : 'text-gray-300 hover:text-rose-400'
            }`}
          />
        </button>
      </div>

      {/* Restaurant Header Card (from sketch 2 top-left) */}
      <div className="relative rounded-3xl overflow-hidden bg-feedo-card border border-white/10 mb-6 shadow-2xl">
        {/* Cover Photo */}
        <div className="h-44 sm:h-56 w-full relative overflow-hidden">
          <img
            src={restaurant.coverImage}
            alt={restaurant.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#14141B] via-black/40 to-transparent" />

          {restaurant.discountBadge && (
            <div className="absolute top-4 left-4 px-3 py-1 rounded-xl bg-feedo-gold text-black font-extrabold text-xs shadow-lg uppercase tracking-wider">
              {restaurant.discountBadge}
            </div>
          )}
        </div>

        {/* Restaurant Info Box */}
        <div className="p-4 sm:p-6 -mt-8 relative z-10 bg-feedo-card rounded-3xl border-t border-white/10 mx-2 mb-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                {restaurant.name}
              </h1>
              <p className="text-xs text-feedo-gold font-medium mt-0.5">
                {restaurant.cuisine.join(' • ')}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-xl text-sm font-extrabold">
                <Star className="w-4 h-4 fill-emerald-400 text-emerald-400" />
                <span>{restaurant.rating}</span>
                <span className="text-[10px] text-gray-400 font-normal">({restaurant.ratingCount}+)</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/5 flex flex-wrap items-center gap-4 text-xs text-gray-300">
            <div className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-feedo-gold" />
              <span>{restaurant.deliveryTime}</span>
            </div>

            <span className="text-gray-600">•</span>

            <div className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-feedo-gold" />
              <span>{restaurant.distance}</span>
            </div>

            <span className="text-gray-600">•</span>

            <span className="text-feedo-gold font-medium truncate max-w-xs">
              {restaurant.address}
            </span>
          </div>
        </div>
      </div>

      {/* Search Dishes Bar (from sketch: "Search dishes...") */}
      <div className="relative mb-4">
        <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={`Search dishes in ${restaurant.name}...`}
          className="w-full bg-[#121217] border border-white/10 focus:border-feedo-gold/70 rounded-2xl pl-10 pr-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors"
        />
      </div>

      {/* Veg / Non-Veg Switch (exact 4-condition mutual exclusion) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <VegFilterSwitch activeFilter={dietaryFilter} onChange={setDietaryFilter} />

        {/* Category Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                selectedCategory === cat
                  ? 'bg-feedo-gold text-black shadow-sm'
                  : 'bg-white/5 text-gray-300 hover:text-white border border-white/5'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Food Menu Items */}
      <div className="space-y-3.5">
        {filteredDishes.length > 0 ? (
          filteredDishes.map((dish) => (
            <DishCard key={dish.id} dish={dish} restaurantName={restaurant.name} />
          ))
        ) : (
          <div className="text-center py-12 px-4 bg-feedo-card rounded-3xl border border-white/5">
            <AlertCircle className="w-8 h-8 text-gray-500 mx-auto mb-2" />
            <p className="text-sm font-bold text-white">No dishes match your filter</p>
            <p className="text-xs text-gray-400 mt-1">Try clearing dietary filters or searching another dish.</p>
            <button
              onClick={() => {
                setDietaryFilter('all');
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="mt-3 px-3 py-1.5 rounded-xl bg-feedo-gold/15 text-feedo-gold text-xs font-bold hover:bg-feedo-gold hover:text-black transition-colors"
            >
              Show All Dishes
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

