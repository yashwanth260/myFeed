import React, { useState } from 'react';
import { MeatProduct, Address } from '../types';
import { MeatProductCard } from '../components/meat/MeatProductCard';
import { ServiceUnavailableView } from '../components/common/ServiceUnavailableView';
import { ArrowLeft, Search, ShieldCheck, Snowflake } from 'lucide-react';

interface MeatListingScreenProps {
  products: MeatProduct[];
  isAvailable?: boolean;
  currentAddress?: Address;
  selectedAddress?: Address;
  onChangeLocation?: () => void;
  onUseGpsLocation?: () => void;
  onBack: () => void;
}

const MEAT_SUBCATEGORIES = ['All', 'Chicken', 'Mutton'];

export const MeatListingScreen: React.FC<MeatListingScreenProps> = ({
  products,
  onBack,
  isAvailable = true,
  selectedAddress,
  onChangeLocation = () => {}
}) => {
  const [selectedSubcategory, setSelectedSubcategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // If Meat delivery is not available in the customer's selected area, render ServiceUnavailableView
  if (!isAvailable) {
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
            <h1 className="text-xl font-black text-white">Meat Delivery</h1>
            <p className="text-xs text-feedo-muted">Area service status</p>
          </div>
        </div>

        <ServiceUnavailableView
          category="meat"
          selectedAddress={selectedAddress}
          onChangeLocation={onChangeLocation}
        />
      </div>
    );
  }

  // Strict category isolation: Only meat products (Chicken, Mutton), excluding seafood, groceries & food
  const meatProducts = products.filter(
    (p) => p.category === 'meat' || ['Chicken', 'Mutton', 'Exotic'].includes(p.subcategory)
  );

  const filteredProducts = meatProducts.filter((p) => {
    if (selectedSubcategory !== 'All' && p.subcategory !== selectedSubcategory) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.subcategory.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="pb-28">
      {/* Top Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5 mb-4">
        <button
          onClick={onBack}
          aria-label="Back to home"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white">Fresh Meat</h1>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative mb-4">
        <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search chicken breast, curry cut, mutton biryani cut..."
          className="w-full bg-[#121217] border border-white/10 focus:border-rose-500/70 rounded-2xl pl-10 pr-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors"
        />
      </div>

      {/* Subcategory Filter Tabs */}
      <div className="mb-6">
        <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar -mx-4 px-4">
          {MEAT_SUBCATEGORIES.map((cat) => {
            const isSelected = selectedSubcategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedSubcategory(cat)}
                className={`flex-shrink-0 px-4 py-2 rounded-2xl text-xs font-bold transition-all ${
                  isSelected
                    ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                    : 'bg-[#14141B] text-gray-300 hover:text-white border border-white/5 hover:border-white/20'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {filteredProducts.map((prod) => (
          <MeatProductCard key={prod.id} product={prod} category="meat" />
        ))}
      </div>

      {/* Empty State */}
      {filteredProducts.length === 0 && (
        <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
          <p className="text-sm font-bold text-white">Meat products are currently unavailable in your area.</p>
          <p className="text-xs text-gray-400 mt-1">Please check back soon or try another search keyword.</p>
        </div>
      )}
    </div>
  );
};
