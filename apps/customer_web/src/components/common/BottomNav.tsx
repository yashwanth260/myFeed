import React from 'react';
import { useCart } from '../../context/CartContext';
import { useOrders } from '../../context/OrderContext';
import { Home, ClipboardList, ShoppingCart, User, ShoppingBag, ArrowRight } from 'lucide-react';
import { GlassFilter } from '../ui/liquid-glass-button';

interface BottomNavProps {
  currentScreen: string;
  onNavigate: (screen: string, params?: any) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentScreen, onNavigate }) => {
  const { totalItemCount, finalPayableAmount, restaurantName, category } = useCart();
  const { activeOrder } = useOrders();

  // Hide on splash and authentication screens
  if (['splash', 'auth'].includes(currentScreen)) {
    return null;
  }

  const hideFloatingCartScreens = ['cart', 'checkout', 'payment', 'order-confirmation', 'auth', 'splash'];
  const showFloatingCart = totalItemCount > 0 && !hideFloatingCartScreens.includes(currentScreen);

  // Exactly 4 navigation items: 1. Home, 2. Orders, 3. Cart, 4. Profile
  const navItems = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      targetScreen: 'home',
      activeScreens: ['home', 'food-listing', 'feedomart', 'meat-listing', 'seafood-listing', 'restaurant-detail', 'explore']
    },
    {
      id: 'orders',
      label: 'Orders',
      icon: ClipboardList,
      targetScreen: 'my-orders',
      activeScreens: ['my-orders', 'live-tracking'],
      pulse: !!activeOrder
    },
    {
      id: 'cart',
      label: 'Cart',
      icon: ShoppingCart,
      targetScreen: 'cart',
      activeScreens: ['cart', 'checkout', 'payment', 'order-confirmation'],
      badge: totalItemCount > 0 ? String(totalItemCount) : null
    },
    {
      id: 'profile',
      label: 'Profile',
      icon: User,
      targetScreen: 'profile',
      activeScreens: ['profile', 'favourites', 'notifications', 'help-support']
    }
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="max-w-md md:max-w-xl mx-auto px-3 sm:px-4 pb-[max(env(safe-area-inset-bottom,0px),12px)] pointer-events-auto">
        
        {/* Floating Cart Bar (Preserves existing ordering workflow) */}
        {showFloatingCart && (
          <div
            onClick={() => onNavigate('cart')}
            className="mb-2.5 p-3 bg-gradient-to-r from-feedo-card to-[#1C1C24] border border-feedo-gold/50 rounded-2xl shadow-gold-glow flex items-center justify-between cursor-pointer transform hover:scale-[1.01] active:scale-[0.99] transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gold-gradient text-black flex items-center justify-center font-bold relative shadow-md">
                <ShoppingBag className="w-5 h-5" />
                <span className="absolute -top-1.5 -right-1.5 bg-black border border-feedo-gold text-feedo-gold text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-extrabold">
                  {totalItemCount}
                </span>
              </div>
              <div className="text-left">
                <p className="text-xs text-gray-400 capitalize">
                  {category === 'food'
                    ? (restaurantName || 'Food Cart')
                    : category === 'feedomart'
                    ? 'Feedomart Cart'
                    : category === 'seafood'
                    ? 'Seafood Cart'
                    : 'Meat Cart'}
                </p>
                <p className="text-sm font-extrabold text-white">
                  ₹{finalPayableAmount}{' '}
                  <span className="text-[10px] font-normal text-feedo-gold">plus taxes</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-feedo-gold font-bold text-xs bg-feedo-gold/10 hover:bg-feedo-gold/20 px-3.5 py-2 rounded-xl border border-feedo-gold/30">
              <span>View Cart</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </div>
        )}

        {/* Floating Rounded Bottom Navigation Bar with Premium Liquid Glass Effect */}
        <nav className="relative overflow-hidden rounded-full sm:rounded-3xl bg-[#0c0c12]/80 backdrop-blur-2xl backdrop-saturate-150 border border-white/[0.14] shadow-[0_10px_35px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.2),inset_0_-1px_1px_rgba(0,0,0,0.5)] px-2 sm:px-3 py-1.5 transition-all">
          {/* Liquid Glass multi-layered shadow overlay */}
          <div className="absolute top-0 left-0 z-0 h-full w-full rounded-full sm:rounded-3xl pointer-events-none shadow-[0_0_8px_rgba(0,0,0,0.03),0_2px_6px_rgba(0,0,0,0.08),inset_3px_3px_0.5px_-3.5px_rgba(255,255,255,0.09),inset_-3px_-3px_0.5px_-3.5px_rgba(255,255,255,0.85),inset_1px_1px_1px_-0.5px_rgba(255,255,255,0.6),inset_-1px_-1px_1px_-0.5px_rgba(255,255,255,0.6),inset_0_0_6px_6px_rgba(255,255,255,0.12),inset_0_0_2px_2px_rgba(255,255,255,0.06),0_0_12px_rgba(0,0,0,0.15)] opacity-50" />
          
          {/* Top Glass Specular Catchlight */}
          <div className="absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-b from-white/[0.05] via-transparent to-black/30 pointer-events-none rounded-full sm:rounded-3xl" />

          {/* Equal 4-Column Layout */}
          <div className="grid grid-cols-4 items-center relative z-10">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.activeScreens.includes(currentScreen);

              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.targetScreen)}
                  aria-label={item.label}
                  className={`group relative flex flex-col items-center justify-center py-1 px-1 rounded-2xl min-h-[44px] transition-all duration-200 select-none ${
                    isActive
                      ? 'text-feedo-gold font-bold'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon
                      className={`w-5 h-5 transition-transform duration-200 ${
                        isActive
                          ? 'scale-110 text-feedo-gold stroke-[2.2]'
                          : 'text-gray-400 group-hover:text-gray-200 stroke-[1.8]'
                      }`}
                    />

                    {/* Live Order Pulsing Indicator */}
                    {item.pulse && (
                      <span className="absolute -top-1 -right-1 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-feedo-gold opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-feedo-gold" />
                      </span>
                    )}

                    {/* Cart Counter Badge */}
                    {item.badge && !item.pulse && (
                      <span className="absolute -top-1.5 -right-2 px-1 min-w-[17px] h-[17px] text-[9px] font-black rounded-full bg-feedo-gold text-black flex items-center justify-center shadow-md leading-none border border-black/30">
                        {item.badge}
                      </span>
                    )}
                  </div>

                  {/* Label below icon */}
                  <span
                    className={`text-[10px] sm:text-[11px] mt-1 font-medium tracking-tight truncate max-w-full leading-tight transition-colors duration-200 ${
                      isActive
                        ? 'text-feedo-gold font-bold'
                        : 'text-gray-400 group-hover:text-gray-300'
                    }`}
                  >
                    {item.label}
                  </span>

                  {/* Active Indicator Underneath */}
                  {isActive && (
                    <span className="absolute bottom-0 w-4 h-0.5 bg-feedo-gold rounded-full shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
                  )}
                </button>
              );
            })}
          </div>
          <GlassFilter />
        </nav>

      </div>
    </div>
  );
};

export default BottomNav;
