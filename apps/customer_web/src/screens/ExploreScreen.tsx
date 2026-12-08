import React, { useState } from 'react';
import { Restaurant, MartProduct, MeatProduct, MainCategory } from '../types';
import { RestaurantCard } from '../components/restaurant/RestaurantCard';
import { DishCard } from '../components/restaurant/DishCard';
import { VegFilterSwitch } from '../components/restaurant/VegFilterSwitch';
import { useDietary } from '../context/DietaryContext';
import { MartProductCard } from '../components/mart/MartProductCard';
import { MeatProductCard } from '../components/meat/MeatProductCard';
import { Search, Compass, Utensils, ShoppingBag, Drumstick, Fish, ArrowLeft } from 'lucide-react';

interface ExploreScreenProps {
  restaurants: Restaurant[];
  martProducts: MartProduct[];
  meatProducts: MeatProduct[];
  onSelectRestaurant: (id: string) => void;
  onSelectCategory: (category: MainCategory) => void;
  onBack: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
}

export const ExploreScreen: React.FC<ExploreScreenProps> = ({
  restaurants,
  martProducts,
  meatProducts,
  onSelectRestaurant,
  onSelectCategory,
  onBack,
  searchQuery: controlledSearchQuery,
  onSearchQueryChange,
}) => {
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const searchQuery = controlledSearchQuery !== undefined ? controlledSearchQuery : localSearchQuery;
  const setSearchQuery = (val: string) => {
    setLocalSearchQuery(val);
    onSearchQueryChange?.(val);
  };
  const [activeTab, setActiveTab] = useState<'all' | 'food' | 'mart' | 'meat' | 'seafood'>('all');
  const { dietaryFilter, setDietaryFilter } = useDietary();

  const q = searchQuery.toLowerCase().trim();

  // 1. Food: Restaurants & Dishes
  const matchingRestaurants = restaurants.filter((r) => {
    if (dietaryFilter === 'veg' && !r.hasVeg) return false;
    if (dietaryFilter === 'non-veg' && !r.hasNonVeg) return false;
    return (
      r.name.toLowerCase().includes(q) ||
      r.cuisine.some((c) => c.toLowerCase().includes(q))
    );
  });

  const matchingDishes = restaurants.flatMap((r) =>
    r.menu
      .filter((m) => {
        if (dietaryFilter === 'veg' && m.type !== 'veg') return false;
        if (dietaryFilter === 'non-veg' && m.type !== 'non-veg') return false;
        return m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
      })
      .map((dish) => ({ dish, restaurantName: r.name }))
  );

  // 2. Feedomart Groceries
  const matchingMart = martProducts.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.subcategory.toLowerCase().includes(q) ||
      p.brand?.toLowerCase().includes(q)
  );

  // 3. Strict Meat Isolation (Chicken, Mutton)
  const matchingMeat = meatProducts
    .filter((p) => p.category === 'meat' || ['Chicken', 'Mutton', 'Exotic'].includes(p.subcategory))
    .filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q)
    );

  // 4. Strict Seafood Isolation (Fish, Seafood, Crab)
  const matchingSeafood = meatProducts
    .filter((p) => p.category === 'seafood' || ['Fish', 'Seafood', 'Crab', 'Prawns'].includes(p.subcategory))
    .filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q)
    );

  const popularKeywords = ['Biryani', 'Burger', 'Milk', 'Chicken Breast', 'Paneer', 'Fish', 'Prawns'];

  return (
    <div className="pb-32 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5">
        <button
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white">Explore Feedo</h1>
          <p className="text-xs text-feedo-muted">Search food, groceries, meat & seafood</p>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-4 top-3.5 w-4 h-4 text-feedo-gold" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search restaurants, biryani, milk, chicken, prawns..."
          className="w-full bg-[#121217] border border-feedo-gold/40 focus:border-feedo-gold rounded-2xl pl-11 pr-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors shadow-gold-sm"
        />
      </div>

      {/* Quick Keyword Pills */}
      {!q && (
        <div>
          <p className="text-xs font-bold text-gray-400 mb-2 uppercase tracking-wider">
            Popular Searches
          </p>
          <div className="flex flex-wrap gap-2">
            {popularKeywords.map((kw) => (
              <button
                key={kw}
                onClick={() => setSearchQuery(kw)}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-gray-300 border border-white/5 transition-colors"
              >
                {kw}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Vertical Filter Tabs */}
      <div className="flex gap-1.5 p-1 bg-[#121217] rounded-2xl border border-white/10 overflow-x-auto no-scrollbar">
        {[
          { id: 'all', label: 'All Results' },
          { id: 'food', label: 'Food & Dining' },
          { id: 'mart', label: 'Feedomart' },
          { id: 'meat', label: 'Prime Meat' }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as any)}
            className={`flex-1 min-w-[76px] py-2 px-2 text-center rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === t.id
                ? 'bg-feedo-gold text-black shadow-gold-sm'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Dietary Preference Filter for Food & Dining / All Results */}
      {(activeTab === 'all' || activeTab === 'food') && (
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <VegFilterSwitch size="sm" activeFilter={dietaryFilter} onChange={setDietaryFilter} />
          {dietaryFilter !== 'all' && (
            <span className="text-[11px] text-feedo-gold font-semibold bg-feedo-gold/10 px-2.5 py-1 rounded-xl border border-feedo-gold/30">
              Showing only {dietaryFilter === 'veg' ? 'Vegetarian' : 'Non-Vegetarian'}
            </span>
          )}
        </div>
      )}

      {/* Results Content */}
      <div className="space-y-6">
        {/* 1. Restaurants (Food) */}
        {(activeTab === 'all' || activeTab === 'food') && matchingRestaurants.length > 0 && (
          <div>
            <h3 className="text-sm font-extrabold text-white mb-3 flex items-center gap-1.5">
              <Utensils className="w-4 h-4 text-feedo-gold" />
              <span>Restaurants ({matchingRestaurants.length})</span>
            </h3>
            <div className="space-y-3">
              {matchingRestaurants.map((r) => (
                <RestaurantCard
                  key={r.id}
                  restaurant={r}
                  onClick={() => onSelectRestaurant(r.id)}
                />
              ))}
            </div>
          </div>
        )}

        {/* 2. Dishes (Food) */}
        {(activeTab === 'all' || activeTab === 'food') && matchingDishes.length > 0 && (
          <div>
            <h3 className="text-sm font-extrabold text-white mb-3">
              Dishes ({matchingDishes.length})
            </h3>
            <div className="space-y-3">
              {matchingDishes.slice(0, 4).map(({ dish, restaurantName }) => (
                <DishCard key={dish.id} dish={dish} restaurantName={restaurantName} />
              ))}
            </div>
          </div>
        )}

        {/* Food Tab Empty State */}
        {activeTab === 'food' && matchingRestaurants.length === 0 && matchingDishes.length === 0 && (
          <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
            <Utensils className="w-10 h-10 text-gray-500 mx-auto mb-3" />
            <p className="text-sm font-bold text-white">Food items are currently unavailable in your area.</p>
            <p className="text-xs text-gray-400 mt-1">Please check back soon or try another search keyword.</p>
          </div>
        )}

        {/* 3. Feedomart Groceries */}
        {(activeTab === 'all' || activeTab === 'mart') && matchingMart.length > 0 && (
          <div>
            <h3 className="text-sm font-extrabold text-white mb-3 flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-emerald-400" />
              <span>Feedomart Essentials ({matchingMart.length})</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {matchingMart.map((p) => (
                <MartProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}

        {/* Feedomart Tab Empty State */}
        {activeTab === 'mart' && matchingMart.length === 0 && (
          <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
            <ShoppingBag className="w-10 h-10 text-gray-500 mx-auto mb-3" />
            <p className="text-sm font-bold text-white">FEEDOMART products are currently unavailable in your area.</p>
            <p className="text-xs text-gray-400 mt-1">Please check back soon or try another search keyword.</p>
          </div>
        )}

        {/* 4. Meat (Chicken, Mutton Only) */}
        {(activeTab === 'all' || activeTab === 'meat') && matchingMeat.length > 0 && (
          <div>
            <h3 className="text-sm font-extrabold text-white mb-3 flex items-center gap-1.5">
              <Drumstick className="w-4 h-4 text-rose-500" />
              <span>Prime Meat Cuts ({matchingMeat.length})</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {matchingMeat.map((p) => (
                <MeatProductCard key={p.id} product={p} category="meat" />
              ))}
            </div>
          </div>
        )}

        {/* Meat Tab Empty State */}
        {activeTab === 'meat' && matchingMeat.length === 0 && (
          <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
            <Drumstick className="w-10 h-10 text-gray-500 mx-auto mb-3" />
            <p className="text-sm font-bold text-white">Meat products are currently unavailable in your area.</p>
            <p className="text-xs text-gray-400 mt-1">Please check back soon or try another search keyword.</p>
          </div>
        )}

        {/* Overall Search No Results */}
        {q &&
          activeTab === 'all' &&
          matchingRestaurants.length === 0 &&
          matchingDishes.length === 0 &&
          matchingMart.length === 0 &&
          matchingMeat.length === 0 && (
            <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
              <Compass className="w-12 h-12 text-gray-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-white">No results found for "{searchQuery}"</h3>
              <p className="text-xs text-gray-400 mt-1">
                Try searching for pizza, biryani, milk, chicken, fish or prawns.
              </p>
            </div>
          )}
      </div>
    </div>
  );
};
