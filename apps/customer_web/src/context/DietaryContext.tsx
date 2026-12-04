import React, { createContext, useContext, useState, useEffect } from 'react';
import { FoodType } from '../types';

export type DietaryFilter = FoodType | 'all';

interface DietaryContextType {
  dietaryFilter: DietaryFilter;
  setDietaryFilter: (filter: DietaryFilter) => void;
  toggleFilter: (filter: FoodType) => void;
  isVeg: boolean;
  isNonVeg: boolean;
}

const DietaryContext = createContext<DietaryContextType | undefined>(undefined);

export const DietaryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dietaryFilter, setDietaryFilterState] = useState<DietaryFilter>(() => {
    try {
      const saved = localStorage.getItem('feedo_dietary_filter');
      if (saved === 'veg' || saved === 'non-veg') return saved;
    } catch {
      // ignore local storage errors
    }
    return 'all';
  });

  const setDietaryFilter = (filter: DietaryFilter) => {
    setDietaryFilterState(filter);
    try {
      localStorage.setItem('feedo_dietary_filter', filter);
    } catch {
      // ignore local storage errors
    }
  };

  const toggleFilter = (filter: FoodType) => {
    if (dietaryFilter === filter) {
      setDietaryFilter('all');
    } else {
      setDietaryFilter(filter);
    }
  };

  return (
    <DietaryContext.Provider
      value={{
        dietaryFilter,
        setDietaryFilter,
        toggleFilter,
        isVeg: dietaryFilter === 'veg',
        isNonVeg: dietaryFilter === 'non-veg'
      }}
    >
      {children}
    </DietaryContext.Provider>
  );
};

export const useDietary = (): DietaryContextType => {
  const context = useContext(DietaryContext);
  if (!context) {
    throw new Error('useDietary must be used within a DietaryProvider');
  }
  return context;
};

