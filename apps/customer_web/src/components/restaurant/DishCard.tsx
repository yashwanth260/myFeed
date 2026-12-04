import React from 'react';
import { MenuItem } from '../../types';
import { useCart } from '../../context/CartContext';
import { useFavourites } from '../../context/FavouritesContext';
import { Plus, Minus, Star, Heart } from 'lucide-react';

interface DishCardProps {
  dish: MenuItem;
  restaurantName: string;
}

export const DishCard: React.FC<DishCardProps> = ({ dish, restaurantName }) => {
  const { addItem, updateQuantity, getItemQuantity } = useCart();
  const { isDishFavourite, toggleDishFavourite } = useFavourites();
  const quantity = getItemQuantity(dish.id);
  const isFav = isDishFavourite(dish.id);

  const handleAdd = () => {
    addItem({
      productId: dish.id,
      name: dish.name,
      price: dish.price,
      image: dish.image,
      category: 'food',
      restaurantId: dish.restaurantId,
      restaurantName,
      unitOrType: dish.type
    });
  };

  return (
    <div className="p-3 sm:p-4 rounded-3xl bg-[#14141B] border border-white/5 hover:border-feedo-gold/30 transition-all flex items-start gap-3 sm:gap-4">
      {/* Left Details */}
      <div className="flex-1 min-w-0">
        {/* Veg/Non-Veg & Bestseller */}
        <div className="flex items-center gap-2 mb-1.5">
          <div
            className={`w-4 h-4 rounded-sm border flex items-center justify-center p-0.5 bg-black/60 ${
              dish.type === 'veg' ? 'border-emerald-500' : 'border-red-500'
            }`}
          >
            {dish.type === 'veg' ? (
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
            ) : (
              <div className="w-0 h-0 border-l-[3.5px] border-l-transparent border-r-[3.5px] border-r-transparent border-b-[6px] border-b-red-500" />
            )}
          </div>

          {dish.isBestseller && (
            <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-feedo-gold/20 text-feedo-gold border border-feedo-gold/30">
              Bestseller
            </span>
          )}

          {dish.rating && (
            <span className="flex items-center gap-0.5 text-[11px] font-bold text-amber-400">
              <Star className="w-3 h-3 fill-amber-400" />
              {dish.rating}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="font-bold text-white text-base leading-snug">
          {dish.name}
        </h3>

        {/* Price */}
        <div className="flex items-center gap-2 mt-1">
          <span className="font-extrabold text-white text-sm">
            ₹{dish.price}
          </span>
          {dish.originalPrice && (
            <span className="text-xs text-gray-500 line-through">
              ₹{dish.originalPrice}
            </span>
          )}
        </div>

        {/* Description */}
        <p className="text-xs text-gray-400 mt-1.5 line-clamp-2 leading-relaxed">
          {dish.description}
        </p>
      </div>

      {/* Right Image & Add Controls */}
      <div className="relative flex flex-col items-center flex-shrink-0 w-24 xs:w-28 sm:w-32">
        <div className="w-24 h-20 xs:w-28 xs:h-24 sm:w-32 sm:h-28 rounded-2xl overflow-hidden bg-black/40 border border-white/10 relative">
          <img
            src={dish.image}
            alt={dish.name}
            className="w-full h-full object-cover"
          />

          {/* Favourite button */}
          <button
            onClick={() => toggleDishFavourite(dish.id)}
            aria-label="Add to favourites"
            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white hover:text-rose-400 transition-colors"
          >
            <Heart
              className={`w-3.5 h-3.5 ${
                isFav ? 'fill-rose-500 text-rose-500' : ''
              }`}
            />
          </button>
        </div>

        {/* Floating Add / Quantity Pill */}
        <div className="-mt-3.5 z-10 w-20 xs:w-24 sm:w-28">
          {quantity === 0 ? (
            <button
              onClick={handleAdd}
              className="w-full py-2 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-sm hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>ADD</span>
            </button>
          ) : (
            <div className="w-full py-1.5 px-2 rounded-xl bg-feedo-card border border-feedo-gold/70 text-feedo-gold font-extrabold text-xs shadow-gold-sm flex items-center justify-between">
              <button
                onClick={() => updateQuantity(dish.id, -1)}
                className="w-6 h-6 rounded-lg bg-white/5 hover:bg-feedo-gold hover:text-black flex items-center justify-center transition-colors"
              >
                <Minus className="w-3 h-3 stroke-[3]" />
              </button>
              <span className="text-white text-xs font-bold px-1">{quantity}</span>
              <button
                onClick={() => updateQuantity(dish.id, 1)}
                className="w-6 h-6 rounded-lg bg-white/5 hover:bg-feedo-gold hover:text-black flex items-center justify-center transition-colors"
              >
                <Plus className="w-3 h-3 stroke-[3]" />
              </button>
            </div>
          )}
        </div>

        {dish.preparationTime && (
          <span className="text-[10px] text-gray-500 mt-1.5">
            {dish.preparationTime}
          </span>
        )}
      </div>
    </div>
  );
};

