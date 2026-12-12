import React, { createContext, useContext, useState, useEffect } from 'react';

interface FavouritesContextType {
  favouriteRestaurantIds: string[];
  favouriteDishIds: string[];
  isRestaurantFavourite: (id: string) => boolean;
  isDishFavourite: (id: string) => boolean;
  toggleRestaurantFavourite: (id: string) => void;
  toggleDishFavourite: (id: string) => void;
}

const FavouritesContext = createContext<FavouritesContextType | undefined>(undefined);

export const FavouritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [favouriteRestaurantIds, setFavouriteRestaurantIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('feedo_fav_restaurants');
      return saved ? JSON.parse(saved) : ['rest-1', 'rest-3']; // Default sample favourites
    } catch {
      return ['rest-1', 'rest-3'];
    }
  });

  const [favouriteDishIds, setFavouriteDishIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('feedo_fav_dishes');
      return saved ? JSON.parse(saved) : ['emp-1', 'truf-1'];
    } catch {
      return ['emp-1', 'truf-1'];
    }
  });

  useEffect(() => {
    localStorage.setItem('feedo_fav_restaurants', JSON.stringify(favouriteRestaurantIds));
  }, [favouriteRestaurantIds]);

  useEffect(() => {
    localStorage.setItem('feedo_fav_dishes', JSON.stringify(favouriteDishIds));
  }, [favouriteDishIds]);

  // Clear old favourites when switching accounts or logging out
  useEffect(() => {
    const handleAccountReset = () => {
      setFavouriteRestaurantIds([]);
      setFavouriteDishIds([]);
    };
    window.addEventListener('feedo-customer-account-reset', handleAccountReset);
    return () => window.removeEventListener('feedo-customer-account-reset', handleAccountReset);
  }, []);

  const isRestaurantFavourite = (id: string) => favouriteRestaurantIds.includes(id);
  const isDishFavourite = (id: string) => favouriteDishIds.includes(id);

  const toggleRestaurantFavourite = (id: string) => {
    setFavouriteRestaurantIds((prev) =>
      prev.includes(id) ? prev.filter((rId) => rId !== id) : [...prev, id]
    );
  };

  const toggleDishFavourite = (id: string) => {
    setFavouriteDishIds((prev) =>
      prev.includes(id) ? prev.filter((dId) => dId !== id) : [...prev, id]
    );
  };

  return (
    <FavouritesContext.Provider
      value={{
        favouriteRestaurantIds,
        favouriteDishIds,
        isRestaurantFavourite,
        isDishFavourite,
        toggleRestaurantFavourite,
        toggleDishFavourite
      }}
    >
      {children}
    </FavouritesContext.Provider>
  );
};

export const useFavourites = () => {
  const context = useContext(FavouritesContext);
  if (!context) throw new Error('useFavourites must be used within a FavouritesProvider');
  return context;
};

