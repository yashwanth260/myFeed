import React, { useState, useEffect, useMemo } from 'react';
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
import { getCurrentDeviceGpsLocation } from './utils/geolocation';
import { Address, Restaurant, MartProduct, MeatProduct } from './types';

const MART_PRODUCTS: MartProduct[] = [];
const MEAT_PRODUCTS: MeatProduct[] = [];
import { Smartphone, Monitor } from 'lucide-react';

const AppContent: React.FC = () => {
  const { isAuthenticated, logout, selectedAddress } = useAuth();
  const { restaurantId, category } = useCart();

  const [currentScreen, setCurrentScreen] = useState<string>('splash');
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>('');
  const [confirmedOrderId, setConfirmedOrderId] = useState<string>('');
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [liveRestaurants, setLiveRestaurants] = useState<Restaurant[]>([]);

  // Fetch only real registered & approved restaurants (and their menus) from backend/PostgreSQL
  useEffect(() => {
    let cancelled = false;
    let lastFetchedAt = 0;
    const loadRestaurants = async () => {
      try {
        lastFetchedAt = Date.now();
        const list = await RestaurantService.getAllRestaurants();
        if (!cancelled) {
          setLiveRestaurants(list);
        }
      } catch {}
    };
    const handleVisibility = () => {
      if (!document.hidden && Date.now() - lastFetchedAt > 15_000) {
        loadRestaurants();
      }
    };
    loadRestaurants();
    const timer = setInterval(() => {
      if (!document.hidden) loadRestaurants();
    }, 60_000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Device frame preview toggle (Mobile frame vs Full desktop width)
  const [isMobileFrameMode, setIsMobileFrameMode] = useState(false);

  // Delivery location selection modal state
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  // Compute location-based service availability across all 4 categories independently
  const locationAvailability = useMemo(() => {
    const userLat = selectedAddress?.latitude ?? 12.9716;
    const userLon = selectedAddress?.longitude ?? 77.5946;
    const label = selectedAddress
      ? `${selectedAddress.areaLocality || selectedAddress.street}, ${selectedAddress.city}`
      : 'Bengaluru Central';
    return AvailabilityService.checkLocationAvailability(userLat, userLon, label, liveRestaurants);
  }, [selectedAddress, liveRestaurants]);

  // Compute nearby restaurants within strict category radius from customer's current GPS location
  const nearbyRestaurants = useMemo(() => {
    const userLat = selectedAddress?.latitude ?? 12.9716;
    const userLon = selectedAddress?.longitude ?? 77.5946;
    const foodOnly = liveRestaurants.filter((r: any) => !r.businessCategory || r.businessCategory === 'FOOD');
    return filterRestaurantsWithinRadius(foodOnly, userLat, userLon, 15.0);
  }, [selectedAddress, liveRestaurants]);

  // Direct Grocery products (shop name hidden from customer, restaurantId kept internally)
  const martProducts = useMemo<MartProduct[]>(() => {
    const userLat = selectedAddress?.latitude ?? 12.9716;
    const userLon = selectedAddress?.longitude ?? 77.5946;
    const groceryShops = filterRestaurantsWithinRadius(
      liveRestaurants.filter((r: any) => r.businessCategory === 'GROCERIES'),
      userLat,
      userLon,
      6.0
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
    const userLat = selectedAddress?.latitude ?? 12.9716;
    const userLon = selectedAddress?.longitude ?? 77.5946;
    const meatShops = filterRestaurantsWithinRadius(
      liveRestaurants.filter((r: any) => r.businessCategory === 'MEAT'),
      userLat,
      userLon,
      10.0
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
    const userLat = selectedAddress?.latitude ?? 12.9716;
    const userLon = selectedAddress?.longitude ?? 77.5946;
    const seaShops = filterRestaurantsWithinRadius(
      liveRestaurants.filter((r: any) => r.businessCategory === 'SEAFOOD'),
      userLat,
      userLon,
      10.0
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

  // Hardware / browser back button navigates to Home cleanly without losing cart/checkout state
  useEffect(() => {
    const onPopState = () => {
      if (currentScreen !== 'home') {
        setCurrentScreen('home');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [currentScreen]);

  // Navigation handler
  const handleNavigate = (screen: string, params?: any) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (screen !== 'home' && screen !== currentScreen) {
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
      {/* Top Device Preview Bar */}
      <div className="w-full bg-[#0F0F14] border-b border-white/5 py-1.5 px-3 sm:px-4 text-xs text-gray-400 flex items-center justify-between gap-2 z-50">
        <div className="flex items-center gap-2 min-w-0">
          <img src="/images/feedo-logo.png" alt="Feedo" className="w-5 h-5 object-contain flex-shrink-0" />
          <span className="font-semibold text-white truncate max-w-[170px] xs:max-w-none">Feedo Customer Platform</span>
          <span className="hidden md:inline text-gray-500">• 20 KM GPS Delivery Availability System</span>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => setIsMobileFrameMode(!isMobileFrameMode)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors border border-white/5"
            title="Toggle Mobile Simulator vs Full Width"
          >
            {isMobileFrameMode ? (
              <>
                <Monitor className="w-3.5 h-3.5 text-feedo-gold" />
                <span className="hidden sm:inline">Desktop Mode</span>
              </>
            ) : (
              <>
                <Smartphone className="w-3.5 h-3.5 text-feedo-gold" />
                <span className="hidden sm:inline">Mobile Frame</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div
        className={`w-full flex-1 flex flex-col transition-all duration-300 ${
          isMobileFrameMode
            ? 'max-w-[420px] my-2 sm:my-4 rounded-3xl sm:rounded-[40px] border-2 sm:border-4 border-[#2A2A38] shadow-2xl overflow-hidden bg-[#0A0A0D]'
            : 'max-w-2xl bg-[#0A0A0D]'
        }`}
      >
        {/* Top Navbar */}
        {showNavbar && (
          <Navbar
            currentScreen={currentScreen}
            onNavigate={(screen, params) => handleNavigate(screen, params)}
            onOpenLocationModal={() => setIsLocationModalOpen(true)}
          />
        )}

        {/* Screen Content */}
        <main className="flex-1 px-3 sm:px-4 pt-2 w-full max-w-full overflow-x-hidden">
          {currentScreen === 'splash' && (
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
                if (cat === 'food') setCurrentScreen('food-listing');
                else if (cat === 'feedomart') setCurrentScreen('feedomart');
                else if (cat === 'meat') setCurrentScreen('meat-listing');
                else if (cat === 'seafood') setCurrentScreen('seafood-listing');
              }}
              onSelectRestaurant={(id) => {
                setSelectedRestaurantId(id);
                setCurrentScreen('restaurant-detail');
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
                setSelectedRestaurantId(id);
                setCurrentScreen('restaurant-detail');
              }}
              onBack={() => setCurrentScreen('home')}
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
              onBack={() => setCurrentScreen('home')}
            />
          )}

          {currentScreen === 'meat-listing' && (
            <MeatListingScreen
              products={meatOnlyProducts}
              onBack={() => setCurrentScreen('home')}
              isAvailable={locationAvailability.meat.isAvailable}
              selectedAddress={selectedAddress || undefined}
              onChangeLocation={() => setIsLocationModalOpen(true)}
            />
          )}

          {currentScreen === 'seafood-listing' && (
            <SeafoodListingScreen
              products={seafoodProducts}
              onBack={() => setCurrentScreen('home')}
              isAvailable={locationAvailability.seafood.isAvailable}
              selectedAddress={selectedAddress || undefined}
              onChangeLocation={() => setIsLocationModalOpen(true)}
            />
          )}

          {currentScreen === 'restaurant-detail' && selectedRestaurant && (
            <RestaurantDetailScreen
              restaurant={selectedRestaurant}
              onBack={() => setCurrentScreen('food-listing')}
              onViewCart={() => setCurrentScreen('cart')}
            />
          )}

          {currentScreen === 'cart' && (
            <CartScreen
              onBack={() => setCurrentScreen('home')}
              onProceedToCheckout={() => setCurrentScreen('checkout')}
              onAddMoreItems={handleAddMoreItems}
            />
          )}

          {currentScreen === 'checkout' && (
            <CheckoutScreen
              onBack={() => setCurrentScreen('cart')}
              onProceedToPayment={() => setCurrentScreen('payment')}
              onAddMoreItems={handleAddMoreItems}
              onEditCart={() => setCurrentScreen('cart')}
            />
          )}

          {currentScreen === 'payment' && (
            <PaymentScreen
              onBack={() => setCurrentScreen('checkout')}
              onPaymentSuccess={(orderId) => {
                setConfirmedOrderId(orderId);
                setTrackingOrderId(orderId);
                setCurrentScreen('order-confirmation');
              }}
            />
          )}

          {currentScreen === 'order-confirmation' && (
            <OrderConfirmationScreen
              orderId={confirmedOrderId}
              onTrackOrder={(orderId) => {
                setTrackingOrderId(orderId);
                setCurrentScreen('live-tracking');
              }}
              onBackToHome={() => setCurrentScreen('home')}
            />
          )}

          {currentScreen === 'live-tracking' && (
            <LiveTrackingScreen
              orderId={trackingOrderId}
              onBack={() => setCurrentScreen('home')}
            />
          )}

          {currentScreen === 'favourites' && (
            <FavouritesScreen
              restaurants={nearbyRestaurants}
              onSelectRestaurant={(id) => {
                setSelectedRestaurantId(id);
                setCurrentScreen('restaurant-detail');
              }}
              onBack={() => setCurrentScreen('home')}
            />
          )}

          {currentScreen === 'profile' && (
            <ProfileScreen
              onNavigate={(s) => handleNavigate(s)}
              onLogout={() => {
                logout();
                setCurrentScreen('auth');
              }}
            />
          )}

          {currentScreen === 'my-orders' && (
            <MyOrdersScreen
              onBack={() => setCurrentScreen('home')}
              onTrackOrder={(orderId) => {
                setTrackingOrderId(orderId);
                setCurrentScreen('live-tracking');
              }}
              onNavigateToCart={() => setCurrentScreen('cart')}
            />
          )}

          {currentScreen === 'notifications' && (
            <NotificationsScreen
              onBack={() => setCurrentScreen('home')}
              onTrackOrder={(orderId) => {
                setTrackingOrderId(orderId);
                setCurrentScreen('live-tracking');
              }}
            />
          )}

          {currentScreen === 'help-support' && (
            <HelpSupportScreen onBack={() => setCurrentScreen('home')} />
          )}

          {currentScreen === 'explore' && (
            <ExploreScreen
              restaurants={nearbyRestaurants}
              martProducts={MART_PRODUCTS}
              meatProducts={MEAT_PRODUCTS}
              onSelectRestaurant={(id) => {
                setSelectedRestaurantId(id);
                setCurrentScreen('restaurant-detail');
              }}
              onSelectCategory={(cat) => {
                if (cat === 'food') setCurrentScreen('food-listing');
                else if (cat === 'feedomart') setCurrentScreen('feedomart');
                else if (cat === 'meat') setCurrentScreen('meat-listing');
                else if (cat === 'seafood') setCurrentScreen('seafood-listing');
              }}
              onBack={() => setCurrentScreen('home')}
            />
          )}

          {currentScreen === 'coins-wallet' && (
            <CoinsWalletScreen
              onBack={() => setCurrentScreen('profile')}
              onExploreFood={() => setCurrentScreen('home')}
            />
          )}

          {currentScreen === 'admin-coins' && (
            <AdminCoinsScreen
              onBack={() => setCurrentScreen('profile')}
            />
          )}

          {currentScreen === 'refer-earn' && (
            <ReferEarnScreen
              onBack={() => setCurrentScreen('profile')}
              onExploreFood={() => setCurrentScreen('home')}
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
