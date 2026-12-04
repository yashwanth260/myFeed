import React from 'react';
import { MainCategory } from '../../types';
import { Utensils, ShoppingBag, Drumstick, ArrowUpRight } from 'lucide-react';

interface CategorySelectorProps {
  onSelectCategory: (category: MainCategory) => void;
  availability?: Record<MainCategory, boolean>;
}

interface CategoryItem {
  id: string;
  targetCategory: MainCategory;
  name: string;
  tagline: string;
  image: string;
  icon: React.ElementType;
  borderColor: string;
  glowColor: string;
  overlayGradient: string;
}

export const CategorySelector: React.FC<CategorySelectorProps> = ({ onSelectCategory, availability }) => {
  const categories: CategoryItem[] = [
    {
      id: 'food',
      targetCategory: 'food',
      name: 'FOOD',
      tagline: 'Restaurants & Cafes',
      image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80',
      icon: Utensils,
      borderColor: 'border-feedo-gold/50 group-hover:border-feedo-gold',
      glowColor: 'group-hover:shadow-[0_0_20px_rgba(212,175,55,0.4)]',
      overlayGradient: 'from-amber-500/25 via-black/40 to-black/75'
    },
    {
      id: 'feedomart',
      targetCategory: 'feedomart',
      name: 'FEEDOMART',
      tagline: 'Groceries & Essentials',
      image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80',
      icon: ShoppingBag,
      borderColor: 'border-emerald-500/50 group-hover:border-emerald-400',
      glowColor: 'group-hover:shadow-[0_0_20px_rgba(16,185,129,0.4)]',
      overlayGradient: 'from-emerald-500/25 via-black/40 to-black/75'
    },
    {
      id: 'meat',
      targetCategory: 'meat',
      name: 'MEAT',
      tagline: 'Fresh Meat',
      image: 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=600&q=80',
      icon: Drumstick,
      borderColor: 'border-rose-500/50 group-hover:border-rose-400',
      glowColor: 'group-hover:shadow-[0_0_20px_rgba(244,63,94,0.4)]',
      overlayGradient: 'from-rose-500/25 via-black/40 to-black/75'
    }
  ];

  return (
    <div className="my-6">
      {/* Section Header */}
      <div className="flex items-center justify-between mb-3 px-1">
        <div>
          <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-1.5">
            <span>What are you looking for?</span>
          </h2>
          <p className="text-xs text-feedo-muted">Select a category to start ordering</p>
        </div>
      </div>

      {/* 3 Circular Category Cards in One Horizontal Row */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {categories.map((cat) => {
          const Icon = cat.icon;
          const isCategoryAvailable = availability ? availability[cat.targetCategory] : true;
          return (
            <div
              key={cat.id}
              onClick={() => onSelectCategory(cat.targetCategory)}
              title={`${cat.name} – ${cat.tagline}${!isCategoryAvailable ? ' (Coming Soon)' : ''}`}
              className="group flex flex-col items-center text-center cursor-pointer select-none"
            >
              {/* Perfect Circular Card */}
              <div
                className={`relative w-full aspect-square rounded-full overflow-hidden bg-[#14141B] border-2 ${cat.borderColor} p-1 shadow-lg ${cat.glowColor} transform group-hover:scale-105 transition-all duration-300 flex items-center justify-center`}
              >
                {/* Coming Soon Badge if Unavailable */}
                {!isCategoryAvailable && (
                  <span className="absolute top-1 right-1 z-30 px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[7px] sm:text-[8px] font-black uppercase shadow tracking-wider">
                    Soon
                  </span>
                )}
                {/* Relevant Background Image */}
                <img
                  src={cat.image}
                  alt={cat.name}
                  className="absolute inset-0 w-full h-full object-cover rounded-full group-hover:scale-110 transition-transform duration-700 pointer-events-none"
                  loading="lazy"
                />

                {/* Subtle Dark Overlay */}
                <div
                  className={`absolute inset-0 bg-black/55 group-hover:bg-black/40 bg-gradient-to-b ${cat.overlayGradient} transition-all duration-300 rounded-full`}
                />

                {/* Yellow Category Icon */}
                <div className="relative z-10 w-8 h-8 sm:w-11 sm:h-11 rounded-full bg-black/65 backdrop-blur-xs border border-white/10 flex items-center justify-center text-feedo-gold group-hover:border-feedo-gold/70 group-hover:scale-110 transition-all shadow-md">
                  <Icon className="w-4 h-4 sm:w-6 sm:h-6 text-feedo-gold drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]" />
                </div>

                {/* Arrow Icon */}
                <div className="absolute bottom-1 right-1 sm:bottom-1.5 sm:right-1.5 z-10 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-black/80 border border-white/20 flex items-center justify-center text-white group-hover:bg-feedo-gold group-hover:text-black group-hover:border-feedo-gold transition-all shadow-sm">
                  <ArrowUpRight className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[2.5]" />
                </div>
              </div>

              {/* Category Name & Tagline */}
              <div className="mt-2 flex flex-col items-center w-full px-0.5">
                <span className="text-[10px] xs:text-xs sm:text-sm font-black text-white tracking-tight xs:tracking-wider group-hover:text-feedo-gold transition-colors truncate max-w-full">
                  {cat.name}
                </span>
                <p className="text-[8px] xs:text-[9px] sm:text-[10px] text-gray-400 truncate max-w-full mt-0.5 leading-tight">
                  {cat.tagline}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default CategorySelector;
