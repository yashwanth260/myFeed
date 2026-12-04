import React from 'react';
import { FoodType } from '../../types';
import { useDietary, DietaryFilter } from '../../context/DietaryContext';

interface VegFilterSwitchProps {
  activeFilter?: DietaryFilter;
  onChange?: (filter: DietaryFilter) => void;
  size?: 'sm' | 'md';
}

export const VegFilterSwitch: React.FC<VegFilterSwitchProps> = ({
  activeFilter: propFilter,
  onChange: propOnChange,
  size = 'md'
}) => {
  const { dietaryFilter, setDietaryFilter } = useDietary();

  const currentFilter = propFilter !== undefined ? propFilter : dietaryFilter;

  const handleChange = (newFilter: DietaryFilter) => {
    setDietaryFilter(newFilter);
    if (propOnChange) {
      propOnChange(newFilter);
    }
  };

  const isVeg = currentFilter === 'veg';
  const isNonVeg = currentFilter === 'non-veg';

  const handleVegClick = () => {
    // If already veg, toggle off (Condition 3: Neither selected -> display all)
    // If non-veg or neither, switch to veg (Condition 4: Both NOT allowed simultaneously)
    if (isVeg) {
      handleChange('all');
    } else {
      handleChange('veg');
    }
  };

  const handleNonVegClick = () => {
    // If already non-veg, toggle off
    // If veg or neither, switch to non-veg (Condition 4: Both NOT allowed simultaneously)
    if (isNonVeg) {
      handleChange('all');
    } else {
      handleChange('non-veg');
    }
  };

  const padding = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-sm';

  return (
    <div className="inline-flex items-center gap-2 p-1 rounded-2xl bg-[#14141A] border border-white/10">
      
      {/* VEG Button */}
      <button
        type="button"
        onClick={handleVegClick}
        className={`flex items-center gap-2 rounded-xl font-bold transition-all ${padding} ${
          isVeg
            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500 shadow-sm shadow-emerald-500/20'
            : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
      >
        {/* Veg Symbol (Green Dot in square) */}
        <div className="w-4 h-4 rounded-sm border border-emerald-500 flex items-center justify-center p-0.5 bg-black/50">
          <div className="w-2 h-2 rounded-full bg-emerald-500" />
        </div>
        <span>VEG</span>
      </button>

      {/* NON-VEG Button */}
      <button
        type="button"
        onClick={handleNonVegClick}
        className={`flex items-center gap-2 rounded-xl font-bold transition-all ${padding} ${
          isNonVeg
            ? 'bg-red-500/20 text-red-400 border border-red-500 shadow-sm shadow-red-500/20'
            : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
      >
        {/* Non-Veg Symbol (Red Triangle in square) */}
        <div className="w-4 h-4 rounded-sm border border-red-500 flex items-center justify-center p-0.5 bg-black/50">
          <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[7px] border-b-red-500" />
        </div>
        <span>NON-VEG</span>
      </button>

      {/* Reset / All Indicator when active */}
      {(isVeg || isNonVeg) && (
        <button
          type="button"
          onClick={() => handleChange('all')}
          className="text-[11px] text-gray-400 hover:text-feedo-gold px-2 py-1 rounded-lg hover:bg-white/5 transition-colors"
        >
          Reset (Show All)
        </button>
      )}

    </div>
  );
};
