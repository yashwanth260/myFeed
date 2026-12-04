import React from 'react';
import { Restaurant } from '../../types';
import { useFavourites } from '../../context/FavouritesContext';
import { Star, Clock, MapPin, Heart, Sparkles } from 'lucide-react';

interface RestaurantCardProps {
  restaurant: Restaurant;
  onClick: () => void;
}

export const RestaurantCard: React.FC<RestaurantCardProps> = ({ restaurant, onClick }) => {
  const { isRestaurantFavourite, toggleRestaurantFavourite } = useFavourites();
  const isFav = isRestaurantFavourite(restaurant.id);

  return (
    <div
      onClick={onClick}
      className="p-3 sm:p-4 rounded-3xl bg-[#14141B] border border-white/5 hover:border-feedo-gold/40 transition-all cursor-pointer group flex flex-col sm:flex-row gap-4 hover:shadow-gold-glow"
    >
      {/* Restaurant Image */}
      <div className="relative w-full sm:w-48 h-36 rounded-2xl overflow-hidden bg-black/40 flex-shrink-0">
        <img
          src={restaurant.image}
          alt={restaurant.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />

        {/* Favourite Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleRestaurantFavourite(restaurant.id);
          }}
          aria-label="Add to favourites"
          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center transition-all hover:scale-110 active:scale-95"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isFav ? 'fill-rose-500 text-rose-500' : 'text-white hover:text-rose-400'
            }`}
          />
        </button>

        {restaurant.discountBadge && (
          <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-lg bg-feedo-gold text-black font-extrabold text-[10px] shadow uppercase tracking-wider">
            {restaurant.discountBadge}
          </div>
        )}
      </div>

      {/* Restaurant Details */}
      <div className="flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3 className="font-extrabold text-white text-base sm:text-lg group-hover:text-feedo-gold transition-colors">
              {restaurant.name}
            </h3>

            <div className="flex items-center gap-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-lg text-xs font-bold flex-shrink-0">
              <Star className="w-3.5 h-3.5 fill-emerald-400 text-emerald-400" />
              <span>{restaurant.rating}</span>
            </div>
          </div>

          <p className="text-xs text-feedo-gold/90 font-medium">
            {restaurant.cuisine.join(', ')}
          </p>

          <p className="text-xs text-gray-400 truncate mt-1">
            {restaurant.address}
          </p>
        </div>

        <div className="mt-3 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-gray-300">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-feedo-gold" />
            <span>{restaurant.deliveryTime}</span>
          </div>

          <span className="text-gray-600">•</span>

          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-feedo-gold" />
            <span>{restaurant.distance}</span>
          </div>

          <span className="text-gray-600">•</span>

          <span className="text-feedo-gold font-semibold">
            ₹{restaurant.priceForTwo} for two
          </span>
        </div>
      </div>
    </div>
  );
};

