import React from 'react';
import { MainCategory } from '../../types';
import { ArrowUpRight } from 'lucide-react';

interface CategorySelectorProps {
  onSelectCategory: (category: MainCategory) => void;
  availability?: Record<MainCategory, boolean>;
}

interface CategoryItem {
  id: string;
  targetCategory: MainCategory;
  name: string;
  tagline: string;
  borderColor: string;
  glowColor: string;
  accentGradient: string;
}

export const CategorySelector: React.FC<CategorySelectorProps> = ({ onSelectCategory, availability }) => {
  const categories: CategoryItem[] = [
    {
      id: 'food',
      targetCategory: 'food',
      name: 'FOOD',
      tagline: 'Restaurants & Cafes',
      borderColor: 'border-feedo-gold/40 group-hover:border-feedo-gold',
      glowColor: 'group-hover:shadow-[0_0_20px_rgba(212,175,55,0.25)]',
      accentGradient: 'from-amber-500/15 via-[#14141B] to-[#0E0E13]',
    },
    {
      id: 'feedomart',
      targetCategory: 'feedomart',
      name: 'FEEDOMART',
      tagline: 'Groceries & Essentials',
      borderColor: 'border-emerald-500/40 group-hover:border-emerald-400',
      glowColor: 'group-hover:shadow-[0_0_20px_rgba(16,185,129,0.25)]',
      accentGradient: 'from-emerald-500/15 via-[#14141B] to-[#0E0E13]',
    },
    {
      id: 'meat',
      targetCategory: 'meat',
      name: 'MEAT',
      tagline: 'Fresh Meat',
      borderColor: 'border-rose-500/40 group-hover:border-rose-400',
      glowColor: 'group-hover:shadow-[0_0_20px_rgba(244,63,94,0.25)]',
      accentGradient: 'from-rose-500/15 via-[#14141B] to-[#0E0E13]',
    },
  ];

  return (
    <div className="my-6">
      {/* Section Header */}
      <div className="flex items-center justify-between mb-3 px-1">
        <div>
          <h2 className="text-lg font-black text-white tracking-tight">
            What are you looking for?
          </h2>
          <p className="text-xs text-feedo-muted">Select a category to start ordering</p>
        </div>
      </div>

      {/* Clean Minimal 3-Column Category Cards (no category icons/logos) */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {categories.map((cat) => {
          const isCategoryAvailable = availability ? availability[cat.targetCategory] : true;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.targetCategory)}
              title={`${cat.name} – ${cat.tagline}${!isCategoryAvailable ? ' (Coming Soon)' : ''}`}
              className={`group relative text-left rounded-2xl p-3 sm:p-4 bg-gradient-to-br ${cat.accentGradient} border ${cat.borderColor} ${cat.glowColor} transition-all duration-200 hover:-translate-y-0.5 cursor-pointer select-none flex flex-col justify-between min-h-[82px] sm:min-h-[96px]`}
            >
              <div className="flex items-start justify-between gap-1 w-full">
                <span className="text-[11px] sm:text-sm font-black text-white tracking-wide group-hover:text-feedo-gold transition-colors truncate">
                  {cat.name}
                </span>
                {!isCategoryAvailable ? (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[7px] sm:text-[8px] font-black uppercase tracking-wider shrink-0">
                    Soon
                  </span>
                ) : (
                  <ArrowUpRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-feedo-gold transition-colors shrink-0" />
                )}
              </div>
              <p className="text-[9px] sm:text-[11px] text-gray-400 mt-1.5 leading-snug line-clamp-2">
                {cat.tagline}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default CategorySelector;
