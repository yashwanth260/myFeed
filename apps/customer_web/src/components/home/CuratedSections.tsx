import React from 'react';
import { Restaurant, MartProduct, MeatProduct, MainCategory } from '../../types';
import { useCart } from '../../context/CartContext';
import { useDietary } from '../../context/DietaryContext';
import { Flame, Award, Plus, Check } from 'lucide-react';

interface CuratedSectionsProps {
  restaurants: Restaurant[];
  martProducts: MartProduct[];
  meatProducts: MeatProduct[];
  onSelectRestaurant: (id: string) => void;
  onNavigateCategory: (category: MainCategory) => void;
}

export const CuratedSections: React.FC<CuratedSectionsProps> = ({
  restaurants,
  martProducts,
  meatProducts,
  onSelectRestaurant,
  onNavigateCategory
}) => {
  const { addItem, getItemQuantity } = useCart();
  const { dietaryFilter } = useDietary();

  // Pick top bestseller dishes across restaurants respecting dietary filter
  const bestsellerDishes = restaurants.flatMap((r) =>
    r.menu
      .filter((m) => {
        if (!m.isBestseller) return false;
        if (dietaryFilter === 'veg' && m.type !== 'veg') return false;
        if (dietaryFilter === 'non-veg' && m.type !== 'non-veg') return false;
        return true;
      })
      .map((dish) => ({ ...dish, restaurantName: r.name, restaurantId: r.id }))
  ).slice(0, 4);

  const popularMartItems = martProducts.slice(0, 4);

  return (
    <div className="space-y-8 my-6">
      
      {/* 1. Best Sellers in Town */}
      {bestsellerDishes.length > 0 && (
        <section>
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-500 fill-orange-500" />
              <span>Bestselling Dishes</span>
            </h3>
            <p className="text-xs text-feedo-muted">Most ordered by Feedo diners this week</p>
          </div>
          <button
            onClick={() => onNavigateCategory('food')}
            className="text-xs font-bold text-feedo-gold hover:underline"
          >
            Explore Menu
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {bestsellerDishes.map((dish) => {
            const qty = getItemQuantity(dish.id);

            return (
              <div
                key={dish.id}
                className="bg-feedo-card border border-white/10 hover:border-feedo-gold/40 rounded-2xl overflow-hidden flex flex-col justify-between group transition-all"
              >
                <div className="relative h-28 w-full overflow-hidden bg-black/40">
                  <img
                    src={dish.image}
                    alt={dish.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {/* Veg / Non-Veg Dot */}
                  <div
                    className={`absolute top-2 left-2 w-4 h-4 rounded bg-black/70 border flex items-center justify-center ${
                      dish.type === 'veg' ? 'border-emerald-500' : 'border-red-500'
                    }`}
                  >
                    <div
                      className={`w-2 h-2 rounded-full ${
                        dish.type === 'veg' ? 'bg-emerald-500' : 'bg-red-500'
                      }`}
                    />
                  </div>
                </div>

                <div className="p-3 flex flex-col flex-1 justify-between">
                  <div>
                    <p className="text-[10px] text-feedo-gold font-semibold truncate">
                      {dish.restaurantName}
                    </p>
                    <h4 className="text-xs font-bold text-white line-clamp-1 mt-0.5">
                      {dish.name}
                    </h4>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-white/5 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-white">
                      ₹{dish.price}
                    </span>

                    <button
                      onClick={() =>
                        addItem({
                          productId: dish.id,
                          name: dish.name,
                          price: dish.price,
                          image: dish.image,
                          category: 'food',
                          restaurantId: dish.restaurantId,
                          restaurantName: dish.restaurantName,
                          unitOrType: dish.type
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-feedo-gold/15 hover:bg-feedo-gold border border-feedo-gold/40 text-feedo-gold hover:text-black text-xs font-extrabold transition-all flex items-center gap-1"
                    >
                      {qty > 0 ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>{qty}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>ADD</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* 2. Popular Near You (Feedomart Flash) */}
      {popularMartItems.length > 0 && (
        <section>
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-400" />
              <span>Feedomart Daily Essentials</span>
            </h3>
            <p className="text-xs text-feedo-muted">Fresh milk, staples & veggies in 10 mins</p>
          </div>
          <button
            onClick={() => onNavigateCategory('feedomart')}
            className="text-xs font-bold text-emerald-400 hover:underline"
          >
            Visit Mart
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {popularMartItems.map((prod) => {
            const qty = getItemQuantity(prod.id);

            return (
              <div
                key={prod.id}
                className="bg-feedo-card border border-white/10 hover:border-emerald-500/40 rounded-2xl overflow-hidden flex flex-col justify-between group transition-all"
              >
                <div className="relative h-28 w-full overflow-hidden bg-white/5 p-2 flex items-center justify-center">
                  <img
                    src={prod.image}
                    alt={prod.name}
                    className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                  {prod.discountPercentage && (
                    <span className="absolute top-2 left-2 text-[9px] font-extrabold bg-emerald-500 text-black px-1.5 py-0.5 rounded">
                      {prod.discountPercentage}% OFF
                    </span>
                  )}
                </div>

                <div className="p-3 flex flex-col flex-1 justify-between">
                  <div>
                    <p className="text-[10px] text-gray-400 font-medium">
                      {prod.unit}
                    </p>
                    <h4 className="text-xs font-bold text-white line-clamp-1 mt-0.5">
                      {prod.name}
                    </h4>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-white/5 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-extrabold text-white">
                        ₹{prod.price}
                      </span>
                      {prod.originalPrice && (
                        <span className="text-[10px] text-gray-500 line-through ml-1">
                          ₹{prod.originalPrice}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() =>
                        addItem({
                          productId: prod.id,
                          name: prod.name,
                          price: prod.price,
                          image: prod.image,
                          category: 'feedomart',
                          unitOrType: prod.unit
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 border border-emerald-500/40 text-emerald-400 hover:text-black text-xs font-extrabold transition-all flex items-center gap-1"
                    >
                      {qty > 0 ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>{qty}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>ADD</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      )}

    </div>
  );
};

