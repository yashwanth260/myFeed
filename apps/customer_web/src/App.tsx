import React, { useState, useEffect, useMemo } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider, useCart } from './context/CartContext';
import { FavouritesProvider } from './context/FavouritesContext';
import { DietaryProvider } from './context/DietaryContext';
import { OrderProvider } from './context/OrderContext';
import { NotificationProvider } from './context/NotificationContext';
import { filterRestaurantsWithinRadius } from './utils/distance';
import { AvailabilityService } from './services/availabilityService';

import { Navbar } from './components/common/Navbar';
import { BottomNav } from './components/common/BottomNav';
import { CartRestrictionModal } from './components/common/CartRestrictionModal';
import { LocationModal } from './components/common/LocationModal';

import { SplashScreen } from './screens/SplashScreen';
import { AuthScreen } from './screens/AuthScreen';
import { HomeScreen } from './screens/HomeScreen';
import { FoodListingScreen } from './screens/FoodListingScreen';
import { FeedomartScreen } from './screens/FeedomartScreen';
import { MeatListingScreen } from './screens/MeatListingScreen';
import { SeafoodListingScreen } from './screens/SeafoodListingScreen';
import { RestaurantDetailScreen } from './screens/RestaurantDetailScreen';
import { CartScreen } from './screens/CartScreen';
import { CheckoutScreen } from './screens/CheckoutScreen';
import { PaymentScreen } from './screens/PaymentScreen';
import { OrderConfirmationScreen } from './screens/OrderConfirmationScreen';
import { LiveTrackingScreen } from './screens/LiveTrackingScreen';
import { FavouritesScreen } from './screens/FavouritesScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { MyOrdersScreen } from './screens/MyOrdersScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { HelpSupportScreen } from './screens/HelpSupportScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { CoinsWalletScreen } from './screens/CoinsWalletScreen';
import { AdminCoinsScreen } from './screens/AdminCoinsScreen';
import { ReferEarnScreen } from './screens/ReferEarnScreen';

import { RestaurantService } from './services/api';
import { getCurrentDeviceGpsLocation, calculateHaversineDistanceKm } from './utils/geolocation';
import { reverseGeocodeCoordinates } from './utils/geocoding';
import { Address, Restaurant, MartProduct, MeatProduct } from './types';

const MART_PRODUCTS: MartProduct[] = [];
const MEAT_PRODUCTS: MeatProduct[] = [];

const AppContent: React.FC = () => {
  const { isAuthenticated, logout, selectedAddress, setSelectedAddress } = useAuth();
  const { restaurantId, category } = useCart();

  const savedNavState = (() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_customer_nav_state') : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const [showIntroSplash, setShowIntroSplash] = useState<boolean>(() => {
    try {
      if (window.location.hash.includes('access_token=') || window.location.search.includes('access_token=')) return false;
      return sessionStorage.getItem('feedo_customer_splash_shown') !== '1';
    } catch {
      return true;
    }
  });

  // Skip splash immediately on Android Google Sign-In deep link
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    CapApp.getLaunchUrl()
      .then((launch) => {
        if (launch?.url?.includes('access_token=') || launch?.url?.includes('id_token=')) {
          try { sessionStorage.setItem('feedo_customer_splash_shown', '1'); } catch {}
          setShowIntroSplash(false);
          setCurrentScreen('auth');
        }
      })
      .catch(() => {});
    CapApp.addListener('appUrlOpen', ({ url }) => {
      if (url?.includes('access_token=') || url?.includes('id_token=')) {
        try { sessionStorage.setItem('feedo_customer_splash_shown', '1'); } catch {}
        setShowIntroSplash(false);
        setCurrentScreen('auth');
      }
    }).then((h) => {
      handle = h;
    });
    return () => {
      handle?.remove().catch(() => {});
    };
  }, []);
  const [currentScreen, setCurrentScreen] = useState<string>(() => {
    if (!isAuthenticated) return 'auth';
    const saved = savedNavState?.currentScreen;
    if (saved && saved !== 'splash' && saved !== 'auth') return saved;
    return 'home';
  });
  const [screenHistory, setScreenHistory] = useState<string[]>(() =>
    Array.isArray(savedNavState?.screenHistory) ? savedNavState.screenHistory : []
  );
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    savedNavState?.selectedRestaurantId || ''
  );
  const [confirmedOrderId, setConfirmedOrderId] = useState<string>(
    savedNavState?.confirmedOrderId || ''
  );
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(
    savedNavState?.trackingOrderId ?? null
  );
  const [liveRestaurants, setLiveRestaurants] = useState<Restaurant[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>(savedNavState?.searchQuery || '');

  useEffect(() => {
    try {
      if (currentScreen && currentScreen !== 'splash') {
        window.localStorage.setItem(
          'feedo_customer_nav_state',
          JSON.stringify({
            currentScreen,
            screenHistory: screenHistory.slice(-15),
            selectedRestaurantId,
            confirmedOrderId,
            trackingOrderId,
            searchQuery,
          })
        );
      }
    } catch {}
  }, [currentScreen, screenHistory, selectedRestaurantId, confirmedOrderId, trackingOrderId, searchQuery]);

  // Fetch only real registered & approved restaurants (and their menus) from backend/PostgreSQL
  useEffect(() => {
    let cancelled = false;
    const loadRestaurants = async () => {
      try {
        const list = await RestaurantService.getAllRestaurants();
        if (!cancelled) {
          setLiveRestaurants(list);
        }
      } catch {}
    };
    const handleFocusOrVisibility = () => {
      if (!document.hidden) {
        loadRestaurants();
      }
    };
    loadRestaurants();
    const timer = setInterval(() => {
      if (!document.hidden) loadRestaurants();
    }, 15_000);
    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, []);

  // Delivery location selection modal state
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  // Automatic live GPS detection on app open + movement updates (>300m)
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    let watchId: number | null = null;

    const applyGpsCoords = async (latitude: number, longitude: number) => {
      try {
        const geocoded = await reverseGeocodeCoordinates(latitude, longitude);
        if (cancelled) return;
        setSelectedAddress({
          id: selectedAddress?.id || `gps_${Date.now()}`,
          type: selectedAddress?.type || 'Other',
          label: 'Current GPS Location',
          name: selectedAddress?.name || 'Feedo Customer',
          phone: selectedAddress?.phone || '',
          flatNumber: geocoded.flatNumber || selectedAddress?.flatNumber || 'Current GPS Pin',
          buildingName: geocoded.buildingName || selectedAddress?.buildingName,
          street: geocoded.street || `GPS ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
          areaLocality: geocoded.areaLocality || geocoded.city || 'Current Location',
          city: geocoded.city || geocoded.areaLocality || 'Current Location',
          district: geocoded.district || '',
          state: geocoded.state || 'Karnataka',
          pincode: geocoded.pincode || '560001',
          landmark: geocoded.landmark,
          latitude,
          longitude,
          isDefault: false,
        });
      } catch {}
    };

    if (sessionStorage.getItem('feedo_gps_checked') !== '1') {
      sessionStorage.setItem('feedo_gps_checked', '1');
      getCurrentDeviceGpsLocation()
        .then((loc) => {
          if (!cancelled && loc.source === 'gps') {
            applyGpsCoords(loc.latitude, loc.longitude);
          }
        })
        .catch(() => {});
    }

    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      try {
        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            if (cancelled) return;
            const curLat = selectedAddress?.latitude;
            const curLon = selectedAddress?.longitude;
            if (
              typeof curLat !== 'number' ||
              typeof curLon !== 'number' ||
              calculateHaversineDistanceKm(curLat, curLon, pos.coords.latitude, pos.coords.longitude) >= 0.3
            ) {
              applyGpsCoords(
                Number(pos.coords.latitude.toFixed(6)),
                Number(pos.coords.longitude.toFixed(6)),
              );
            }
          },
          () => {},
          { enableHighAccuracy: false, maximumAge: 60000, timeout: 15000 },
        );
      } catch {}
    }

    return () => {
      cancelled = true;
      if (watchId !== null) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {}
      }
    };
  }, [isAuthenticated]);

  // Compute location-based service availability across all 4 categories independently
  const locationAvailability = useMemo(() => {
    const userLat = selectedAddress?.latitude ?? 13.2473;
    const userLon = selectedAddress?.longitude ?? 77.7126;
    const label = selectedAddress
      ? `${selectedAddress.areaLocality || selectedAddress.street}, ${selectedAddress.city}`
      : 'Devanahalli, Bengaluru';
    return AvailabilityService.checkLocationAvailability(userLat, userLon, label, liveRestaurants);
  }, [selectedAddress, liveRestaurants]);

  // Compute nearby restaurants within 25.0 km radius from customer's current GPS location
  const nearbyRestaurants = useMemo(() => {
    const userLat = selectedAddress?.latitude ?? 13.2473;
    const userLon = selectedAddress?.longitude ?? 77.7126;
    const foodOnly = liveRestaurants.filter((r: any) => !r.businessCategory || r.businessCategory === 'FOOD');
    return filterRestaurantsWithinRadius(foodOnly, userLat, userLon, 25.0);
  }, [selectedAddress, liveRestaurants]);

  // Direct Grocery products (shop name hidden from customer, restaurantId kept internally)
  const martProducts = useMemo<MartProduct[]>(() => {
    const userLat = selectedAddress?.latitude ?? 13.2473;
    const userLon = selectedAddress?.longitude ?? 77.7126;
    const groceryShops = filterRestaurantsWithinRadius(
      liveRestaurants.filter((r: any) => r.businessCategory === 'GROCERIES'),
      userLat,
      userLon,
      25.0
    );
    const dynamicProducts: MartProduct[] = [];
    for (const shop of groceryShops) {
      for (const dish of shop.menu || []) {
        const d = dish as any;
        dynamicProducts.push({
          id: dish.id,
          name: dish.name,
          category: 'feedomart',
          subcategory: d.category || 'Groceries',
          price: dish.price,
          unit: '1 pack',
          image: d.imageUrl || d.image || '',
          imageUrl: d.imageUrl || d.image || '',
          description: dish.description || '',
          inStock: d.isAvailable !== false,
          restaurantId: shop.id,
        } as any);
      }
    }
    return dynamicProducts.length > 0 ? dynamicProducts : MART_PRODUCTS;
  }, [selectedAddress, liveRestaurants]);

  // Strictly isolate Meat (shop name hidden) and Seafood from approved category shops
  const meatOnlyProducts = useMemo<MeatProduct[]>(() => {
    const userLat = selectedAddress?.latitude ?? 13.2473;
    const userLon = selectedAddress?.longitude ?? 77.7126;
    const meatShops = filterRestaurantsWithinRadius(
      liveRestaurants.filter((r: any) => r.businessCategory === 'MEAT'),
      userLat,
      userLon,
      25.0
    );
    const dynamicMeat: MeatProduct[] = [];
    for (const shop of meatShops) {
      for (const dish of shop.menu || []) {
        const d = dish as any;
        dynamicMeat.push({
          id: dish.id,
          name: dish.name,
          category: 'meat',
          subcategory: d.category || 'Chicken',
          price: dish.price,
          weight: '500g',
          netWeight: '500g',
          image: d.imageUrl || d.image || '',
          imageUrl: d.imageUrl || d.image || '',
          description: dish.description || '',
          inStock: d.isAvailable !== false,
          restaurantId: shop.id,
        } as any);
      }
    }
    return dynamicMeat.length > 0
      ? dynamicMeat
      : MEAT_PRODUCTS.filter((p) => p.category === 'meat' || ['Chicken', 'Mutton', 'Exotic'].includes(p.subcategory));
  }, [selectedAddress, liveRestaurants]);

  const seafoodProducts = useMemo<MeatProduct[]>(() => {
    const userLat = selectedAddress?.latitude ?? 13.2473;
    const userLon = selectedAddress?.longitude ?? 77.7126;
    const seaShops = filterRestaurantsWithinRadius(
      liveRestaurants.filter((r: any) => r.businessCategory === 'SEAFOOD'),
      userLat,
      userLon,
      25.0
    );
    const dynamicSea: MeatProduct[] = [];
    for (const shop of seaShops) {
      for (const dish of shop.menu || []) {
        const d = dish as any;
        dynamicSea.push({
          id: dish.id,
          name: dish.name,
          category: 'seafood',
          subcategory: 'Fish',
          price: dish.price,
          weight: '500g',
          netWeight: '500g',
          image: d.imageUrl || d.image || '',
          imageUrl: d.imageUrl || d.image || '',
          description: dish.description || '',
          inStock: d.isAvailable !== false,
          restaurantId: shop.id,
          shopName: (shop as any).hideShopNameFromCustomer ? undefined : shop.name,
        } as any);
      }
    }
    return dynamicSea.length > 0
      ? dynamicSea
      : MEAT_PRODUCTS.filter((p) => p.category === 'seafood' || ['Fish', 'Seafood', 'Crab', 'Prawns'].includes(p.subcategory));
  }, [selectedAddress, liveRestaurants]);

  const goBack = (fallback: string = 'home') => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setScreenHistory((prev) => {
      if (prev.length === 0) {
        setCurrentScreen(fallback);
        return prev;
      }
      const nextStack = prev.slice(0, -1);
      const previousScreen = prev[prev.length - 1] || fallback;
      setCurrentScreen(previousScreen);
      return nextStack;
    });
  };

  // Hardware / browser back button navigates back through screen history cleanly
  useEffect(() => {
    const onPopState = () => {
      if (currentScreen !== 'home' && currentScreen !== 'splash' && currentScreen !== 'auth') {
        goBack('home');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [currentScreen]);

  // Navigation handler
  const handleNavigate = (screen: string, params?: any) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (screen !== currentScreen && currentScreen !== 'splash' && currentScreen !== 'auth') {
      setScreenHistory((prev) => [...prev, currentScreen]);
      window.history.pushState({ screen }, '', `#${screen}`);
    }

    if (screen === 'restaurant-detail' && params?.restaurantId) {
      setSelectedRestaurantId(params.restaurantId);
    }
    if (screen === 'live-tracking' && params?.orderId) {
      setTrackingOrderId(params.orderId);
    }
    setCurrentScreen(screen);
  };

  // Add More Items handler: Strictly navigates to same restaurant or store preserving cart
  const handleAddMoreItems = () => {
    if (category === 'food' && restaurantId) {
      setSelectedRestaurantId(restaurantId);
      setCurrentScreen('restaurant-detail');
    } else if (category === 'feedomart') {
      setCurrentScreen('feedomart');
    } else if (category === 'meat') {
      setCurrentScreen('meat-listing');
    } else if (category === 'seafood') {
      setCurrentScreen('seafood-listing');
    } else {
      setCurrentScreen('home');
    }
  };

  const selectedRestaurant =
    nearbyRestaurants.find((r) => r.id === selectedRestaurantId) ||
    nearbyRestaurants[0];

  const screensWithoutNavbar = ['splash', 'auth'];
  const showNavbar = !screensWithoutNavbar.includes(currentScreen);

  return (
    <div className="min-h-screen bg-[#070709] text-white flex flex-col items-center">
      {/* Main Container */}
      <div className="w-full flex-1 flex flex-col max-w-2xl bg-[#0A0A0D]">
        {/* Top Navbar */}
        {showNavbar && (
          <Navbar
            currentScreen={currentScreen}
            onNavigate={(screen, params) => handleNavigate(screen, params)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
          />
        )}

        {/* Screen Content */}
        <main className="flex-1 px-3 sm:px-4 pt-2 w-full max-w-full overflow-x-clip">
          {showIntroSplash && (
            <SplashScreen
              onComplete={() => {
                try {
                  sessionStorage.setItem('feedo_customer_splash_shown', '1');
                } catch {}
                setShowIntroSplash(false);
              }}
            />
          )}
          {!showIntroSplash && currentScreen === 'splash' && (
            <SplashScreen onComplete={() => setCurrentScreen(isAuthenticated ? 'home' : 'auth')} />
          )}

          {currentScreen === 'auth' && (
            <AuthScreen
              onSuccess={() => setCurrentScreen('home')}
              onSkip={() => setCurrentScreen('home')}
            />
          )}

          {currentScreen === 'home' && (
            <HomeScreen
              restaurants={nearbyRestaurants}
              martProducts={martProducts}
              meatProducts={meatOnlyProducts}
              onSelectCategory={(cat) => {
                if (cat === 'food') handleNavigate('food-listing');
                else if (cat === 'feedomart') handleNavigate('feedomart');
                else if (cat === 'meat') handleNavigate('meat-listing');
                else if (cat === 'seafood') handleNavigate('seafood-listing');
              }}
              onSelectRestaurant={(id) => {
                handleNavigate('restaurant-detail', { restaurantId: id });
              }}
              onNavigate={(s) => handleNavigate(s)}
              availability={locationAvailability}
              selectedAddress={selectedAddress || undefined}
              onChangeLocation={() => setIsLocationModalOpen(true)}
            />
          )}

          {currentScreen === 'food-listing' && (
            <FoodListingScreen
              restaurants={nearbyRestaurants}
              onSelectRestaurant={(id) => {
                handleNavigate('restaurant-detail', { restaurantId: id });
              }}
              onBack={() => goBack('home')}
              selectedAddress={selectedAddress || undefined}
              onChangeLocation={() => setIsLocationModalOpen(true)}
            />
          )}

          {currentScreen === 'feedomart' && (
            <FeedomartScreen
              products={martProducts}
              isAvailable={locationAvailability.feedomart.isAvailable}
              selectedAddress={selectedAddress || undefined}
              onChangeLocation={() => setIsLocationModalOpen(true)}
              onBack={() => goBack('home')}
            />
          )}

          {currentScreen === 'meat-listing' && (
            <MeatListingScreen
              products={meatOnlyProducts}
              onBack={() => goBack('home')}
              isAvailable={locationAvailability.meat.isAvailable}
              selectedAddress={selectedAddress || undefined}
              onChangeLocation={() => setIsLocationModalOpen(true)}
            />
          )}

          {currentScreen === 'seafood-listing' && (
            <SeafoodListingScreen
              products={seafoodProducts}
              onBack={() => goBack('home')}
              isAvailable={locationAvailability.seafood.isAvailable}
              selectedAddress={selectedAddress || undefined}
              onChangeLocation={() => setIsLocationModalOpen(true)}
            />
          )}

          {currentScreen === 'restaurant-detail' && (
            selectedRestaurant ? (
              <RestaurantDetailScreen
                restaurant={selectedRestaurant}
                onBack={() => goBack('food-listing')}
                onViewCart={() => handleNavigate('cart')}
              />
            ) : (
              <div className="py-20 text-center text-sm text-gray-400">Loading restaurant menu...</div>
            )
          )}

          {currentScreen === 'cart' && (
            <CartScreen
              onBack={() => goBack('home')}
              onGoHome={() => handleNavigate('home')}
              onProceedToCheckout={() => handleNavigate('checkout')}
              onAddMoreItems={handleAddMoreItems}
            />
          )}

          {currentScreen === 'checkout' && (
            <CheckoutScreen
              onBack={() => goBack('cart')}
              onPaymentSuccess={(orderId) => {
                setConfirmedOrderId(orderId);
                setTrackingOrderId(orderId);
                handleNavigate('order-confirmation');
              }}
              onAddMoreItems={handleAddMoreItems}
              onEditCart={() => handleNavigate('cart')}
            />
          )}

          {currentScreen === 'payment' && (
            <PaymentScreen
              onBack={() => goBack('checkout')}
              onPaymentSuccess={(orderId) => {
                setConfirmedOrderId(orderId);
                setTrackingOrderId(orderId);
                handleNavigate('order-confirmation');
              }}
            />
          )}

          {currentScreen === 'order-confirmation' && (
            <OrderConfirmationScreen
              orderId={confirmedOrderId}
              onTrackOrder={(orderId) => {
                handleNavigate('live-tracking', { orderId });
              }}
              onBackToHome={() => goBack('home')}
            />
          )}

          {currentScreen === 'live-tracking' && (
            <LiveTrackingScreen
              orderId={trackingOrderId}
              onBack={() => goBack('home')}
            />
          )}

          {currentScreen === 'favourites' && (
            <FavouritesScreen
              restaurants={nearbyRestaurants}
              onSelectRestaurant={(id) => {
                handleNavigate('restaurant-detail', { restaurantId: id });
              }}
              onBack={() => goBack('home')}
            />
          )}

          {currentScreen === 'profile' && (
            <ProfileScreen
              onNavigate={(s) => handleNavigate(s)}
              onBack={() => goBack('home')}
              onLogout={() => {
                logout();
                setScreenHistory([]);
                try {
                  window.localStorage.removeItem('feedo_customer_nav_state');
                } catch {}
                setCurrentScreen('auth');
              }}
            />
          )}

          {currentScreen === 'my-orders' && (
            <MyOrdersScreen
              onBack={() => goBack('home')}
              onTrackOrder={(orderId) => {
                handleNavigate('live-tracking', { orderId });
              }}
              onNavigateToCart={() => handleNavigate('cart')}
            />
          )}

          {currentScreen === 'notifications' && (
            <NotificationsScreen
              onBack={() => goBack('home')}
              onTrackOrder={(orderId) => {
                handleNavigate('live-tracking', { orderId });
              }}
            />
          )}

          {currentScreen === 'help-support' && (
            <HelpSupportScreen onBack={() => goBack('home')} />
          )}

          {currentScreen === 'explore' && (
            <ExploreScreen
              restaurants={nearbyRestaurants}
              martProducts={martProducts}
              meatProducts={[...meatOnlyProducts, ...seafoodProducts]}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onSelectRestaurant={(id) => {
                handleNavigate('restaurant-detail', { restaurantId: id });
              }}
              onSelectCategory={(cat) => {
                if (cat === 'food') handleNavigate('food-listing');
                else if (cat === 'feedomart') handleNavigate('feedomart');
                else if (cat === 'meat') handleNavigate('meat-listing');
                else if (cat === 'seafood') handleNavigate('seafood-listing');
              }}
              onBack={() => goBack('home')}
            />
          )}

          {currentScreen === 'coins-wallet' && (
            <CoinsWalletScreen
              onBack={() => goBack('profile')}
              onExploreFood={() => handleNavigate('home')}
            />
          )}

          {currentScreen === 'admin-coins' && (
            <AdminCoinsScreen
              onBack={() => goBack('profile')}
            />
          )}

          {currentScreen === 'refer-earn' && (
            <ReferEarnScreen
              onBack={() => goBack('profile')}
              onExploreFood={() => handleNavigate('home')}
            />
          )}
        </main>

        {/* Fixed Bottom Navigation & Floating Cart Bar */}
        <BottomNav
          currentScreen={currentScreen}
          onNavigate={(screen, params) => handleNavigate(screen, params)}
        />

        {/* Global Cart Conflict Dialog (Enforces Condition 1 & 2) */}
        <CartRestrictionModal />

        {/* Global Location Selection Modal */}
        <LocationModal
          isOpen={isLocationModalOpen}
          onClose={() => setIsLocationModalOpen(false)}
        />
      </div>
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <DietaryProvider>
          <FavouritesProvider>
            <OrderProvider>
              <NotificationProvider>
                <AppContent />
              </NotificationProvider>
            </OrderProvider>
          </FavouritesProvider>
        </DietaryProvider>
      </CartProvider>
    </AuthProvider>
  );
}

export default App;
