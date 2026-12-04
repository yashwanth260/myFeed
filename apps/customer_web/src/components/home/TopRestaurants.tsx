import React from 'react';
import { Restaurant } from '../../types';
import { useFavourites } from '../../context/FavouritesContext';
import { useDietary } from '../../context/DietaryContext';
import { Star, Clock, MapPin, Heart, Sparkles } from 'lucide-react';

interface TopRestaurantsProps {
  restaurants: Restaurant[];
  onSelectRestaurant: (restaurantId: string) => void;
  onViewAll: () => void;
  onOpenLocationModal?: () => void;
}

export const TopRestaurants: React.FC<TopRestaurantsProps> = ({
  restaurants,
  onSelectRestaurant,
  onViewAll,
  onOpenLocationModal
}) => {
  const { isRestaurantFavourite, toggleRestaurantFavourite } = useFavourites();
  const { dietaryFilter } = useDietary();

  const displayedRestaurants = restaurants.filter((r) => {
    if (dietaryFilter === 'veg' && !r.hasVeg) return false;
    if (dietaryFilter === 'non-veg' && !r.hasNonVeg) return false;
    return true;
  });

  return (
    <div className="my-6">
      {/* Section Header */}
      <div className="flex items-center justify-between mb-3 px-1">
        <div>
          <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-1.5">
            <span>Top Restaurants</span>
            <Sparkles className="w-4 h-4 text-feedo-gold" />
          </h2>
          <p className="text-xs text-feedo-muted">Curated top-rated dining spots near you</p>
        </div>
        <button
          onClick={onViewAll}
          className="text-xs font-bold text-feedo-gold hover:underline flex items-center gap-0.5"
        >
          See All ({displayedRestaurants.length})
        </button>
      </div>

      {/* Vertical Single-Column List of Horizontal Cards */}
      {displayedRestaurants.length > 0 ? (
        <div className="flex flex-col gap-3.5">
          {displayedRestaurants.map((rest) => {
            const isFav = isRestaurantFavourite(rest.id);

            return (
              <div
                key={rest.id}
                onClick={() => onSelectRestaurant(rest.id)}
                className="w-full p-2.5 xs:p-3 sm:p-3.5 rounded-3xl bg-feedo-card border border-white/5 hover:border-feedo-gold/40 transition-all cursor-pointer group flex flex-row gap-2.5 xs:gap-3.5 sm:gap-4 hover:shadow-gold-glow"
              >
                {/* Left Section: Food Image + Heart + Promo Badge */}
                <div className="relative w-24 xs:w-28 sm:w-36 h-24 xs:h-28 sm:h-36 rounded-2xl overflow-hidden bg-black/40 flex-shrink-0">
                  <img
                    src={rest.image}
                    alt={rest.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />

                  {/* Dark gradient overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30 pointer-events-none" />

                  {/* Favourite / Heart Icon on Top-Right of Image */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleRestaurantFavourite(rest.id);
                    }}
                    aria-label="Add to favourites"
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center transition-all hover:scale-110 active:scale-95 z-10"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 transition-colors ${
                        isFav
                          ? 'fill-rose-500 text-rose-500'
                          : 'text-white hover:text-rose-400'
                      }`}
                    />
                  </button>

                  {/* Promotional Offer Badge at Bottom of Image */}
                  {rest.discountBadge && (
                    <div className="absolute bottom-1.5 inset-x-1.5 px-1.5 py-0.5 rounded-md bg-feedo-gold text-black font-black text-[9px] sm:text-[10px] shadow uppercase tracking-wider text-center truncate">
                      {rest.discountBadge}
                    </div>
                  )}
                </div>

                {/* Right Section: Details */}
                <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                  <div>
                    {/* Restaurant Name & Rating Badge */}
                    <div className="flex items-start justify-between gap-1.5 mb-1">
                      <h3 className="font-extrabold text-white text-sm sm:text-base truncate group-hover:text-feedo-gold transition-colors">
                        {rest.name}
                      </h3>

                      <div className="flex items-center gap-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded-lg text-xs font-bold flex-shrink-0">
                        <Star className="w-3 h-3 fill-emerald-400 text-emerald-400" />
                        <span>{rest.rating}</span>
                      </div>
                    </div>

                    {/* Food Categories / Cuisines */}
                    <p className="text-xs text-feedo-gold/90 font-medium truncate">
                      {rest.cuisine.join(', ')}
                    </p>

                    {/* Restaurant Location / Address */}
                    <p className="text-xs text-gray-400 truncate mt-1 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-gray-500 flex-shrink-0" />
                      <span className="truncate">{rest.address}</span>
                    </p>
                  </div>

                  {/* Delivery Time, Distance, and Price for Two */}
                  <div className="mt-2.5 pt-2 border-t border-white/5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-gray-300">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 text-gray-300">
                        <Clock className="w-3.5 h-3.5 text-feedo-gold flex-shrink-0" />
                        <span className="text-[11px] sm:text-xs">{rest.deliveryTime}</span>
                      </div>

                      <span className="text-gray-600">•</span>

                      <span className="text-[11px] sm:text-xs text-gray-400 truncate">
                        {rest.distance}
                      </span>
                    </div>

                    {/* Average price for two people */}
                    <span className="text-feedo-gold font-bold text-[11px] sm:text-xs">
                      ₹{rest.priceForTwo} for two
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-5 rounded-3xl bg-feedo-card border border-white/5 text-center space-y-2">
          <Clock className="w-8 h-8 text-feedo-gold mx-auto" />
          <h4 className="text-xs sm:text-sm font-bold text-white">No registered restaurants available yet.</h4>
          <p className="text-[11px] text-gray-400 max-w-xs mx-auto">
            Register a restaurant in the Restaurant Portal, add menu items, and approve it in Admin to order food here.
          </p>
        </div>
      )}
    </div>
  );
};
