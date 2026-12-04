import React, { useState } from 'react';
import { Restaurant } from '../types';
import { useFavourites } from '../context/FavouritesContext';
import { RESTAURANTS } from '../data/mockData';
import { RestaurantCard } from '../components/restaurant/RestaurantCard';
import { DishCard } from '../components/restaurant/DishCard';
import { Heart, ArrowLeft, Utensils, Sparkles } from 'lucide-react';

interface FavouritesScreenProps {
  restaurants?: Restaurant[];
  onSelectRestaurant: (id: string) => void;
  onBack: () => void;
}

export const FavouritesScreen: React.FC<FavouritesScreenProps> = ({
  restaurants: propRestaurants,
  onSelectRestaurant,
  onBack
}) => {
  const { favouriteRestaurantIds, favouriteDishIds } = useFavourites();
  const [tab, setTab] = useState<'restaurants' | 'dishes'>('restaurants');

  const sourceRestaurants = propRestaurants || [];

  // Filter favourite restaurants
  const favRestaurants = sourceRestaurants.filter((r) =>
    favouriteRestaurantIds.includes(r.id)
  );

  // Filter favourite dishes
  const favDishes = sourceRestaurants.flatMap((r) =>
    r.menu
      .filter((m) => favouriteDishIds.includes(m.id))
      .map((dish) => ({ dish, restaurantName: r.name }))
  );

  const totalCount =
    tab === 'restaurants' ? favRestaurants.length : favDishes.length;

  return (
    <div className="pb-28">
      {/* Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5 mb-4">
        <button
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <span>Your Favourites</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 font-bold">
              {totalCount} saved
            </span>
          </h1>
          <p className="text-xs text-feedo-muted">Quick access to your most-loved places & bites</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 bg-[#121217] rounded-2xl border border-white/10 mb-6">
        <button
          onClick={() => setTab('restaurants')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
            tab === 'restaurants'
              ? 'bg-feedo-gold text-black shadow-gold-sm'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Utensils className="w-3.5 h-3.5" />
          <span>Restaurants ({favRestaurants.length})</span>
        </button>

        <button
          onClick={() => setTab('dishes')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
            tab === 'dishes'
              ? 'bg-feedo-gold text-black shadow-gold-sm'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Heart className="w-3.5 h-3.5" />
          <span>Dishes ({favDishes.length})</span>
        </button>
      </div>

      {/* Content */}
      {tab === 'restaurants' ? (
        favRestaurants.length > 0 ? (
          <div className="space-y-4">
            {favRestaurants.map((rest) => (
              <RestaurantCard
                key={rest.id}
                restaurant={rest}
                onClick={() => onSelectRestaurant(rest.id)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
            <Heart className="w-12 h-12 text-gray-600 mx-auto mb-3" />
            <h3 className="text-base font-bold text-white">No Favourite Restaurants Yet</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
              Tap the heart icon on any restaurant card to save your favorite dining places here.
            </p>
          </div>
        )
      ) : favDishes.length > 0 ? (
        <div className="space-y-3.5">
          {favDishes.map(({ dish, restaurantName }) => (
            <DishCard key={dish.id} dish={dish} restaurantName={restaurantName} />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
          <Heart className="w-12 h-12 text-gray-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">No Favourite Dishes Yet</h3>
          <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
            Tap the heart icon on any dish to save it for quick reordering.
          </p>
        </div>
      )}
    </div>
  );
};

