import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ToastContainer } from './components/common/ToastContainer';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { NotificationsDrawer } from './components/layout/NotificationsDrawer';
import { OfflineModal } from './components/layout/OfflineModal';
import { SignOutConfirmModal } from './components/common/SignOutConfirmModal';
import { PermissionReminderDialog } from './components/common/PermissionReminderDialog';

// Modals
import { IncomingOrderModal } from './screens/main/IncomingOrderModal';
import { OrderDetailModal } from './screens/main/OrderDetailModal';
import { RejectOrderModal } from './screens/main/RejectOrderModal';

// Pre-auth screens
import { SplashScreen } from './screens/preauth/SplashScreen';
import { WelcomeScreen } from './screens/preauth/WelcomeScreen';
import { OnboardingScreen } from './screens/preauth/OnboardingScreen';
import { TermsConditionsScreen } from './screens/preauth/TermsConditionsScreen';
import { PrivacyPolicyScreen } from './screens/preauth/PrivacyPolicyScreen';
import { LegalAcceptanceScreen } from './screens/preauth/LegalAcceptanceScreen';
import { PermissionsScreen } from './screens/preauth/PermissionsScreen';
import { LoginScreen } from './screens/preauth/LoginScreen';
import { OtpScreen } from './screens/preauth/OtpScreen';
import { RegistrationScreen } from './screens/preauth/RegistrationScreen';
import { DocumentUploadScreen } from './screens/preauth/DocumentUploadScreen';
import { VerificationStatusScreen } from './screens/preauth/VerificationStatusScreen';
import { ApprovalScreen } from './screens/preauth/ApprovalScreen';
import { RestaurantSetupScreen } from './screens/preauth/RestaurantSetupScreen';

// Main screens
import { DashboardScreen } from './screens/main/DashboardScreen';
import { OrdersScreen } from './screens/main/OrdersScreen';
import { MenuScreen } from './screens/main/MenuScreen';
import { FinanceScreen } from './screens/main/FinanceScreen';
import { AnalyticsScreen } from './screens/main/AnalyticsScreen';
import { ReviewsScreen } from './screens/main/ReviewsScreen';
import { OffersScreen } from './screens/main/OffersScreen';
import { ProfileScreen } from './screens/main/ProfileScreen';
import { DocumentsScreen } from './screens/main/DocumentsScreen';
import { StaffScreen } from './screens/main/StaffScreen';
import { NotificationsScreen } from './screens/main/NotificationsScreen';
import { InventoryScreen } from './screens/main/InventoryScreen';
import { SupportScreen } from './screens/main/SupportScreen';
import { SettingsScreen } from './screens/main/SettingsScreen';
import { AdminScreen } from './screens/main/AdminScreen';

import {
  VolumeX,
  LayoutDashboard,
  ShoppingBag,
  Utensils,
  TicketPercent,
  BarChart3,
  Wallet,
  Star,
  Store,
  Settings,
  LogOut,
} from 'lucide-react';
import { ScreenName } from './context/AppContext';

const MainAppContent: React.FC = () => {
  const {
    currentScreen,
    setScreen,
    restaurant,
    currentUserRole,
    orders,
    setIsSignOutModalOpen,
    isAudioUnlocked,
    unlockAudio,
    showToast,
  } = useApp();

  const activeOrdersCount = orders.filter((o) =>
    ['PAYMENT_CONFIRMED', 'RESTAURANT_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'RIDER_ARRIVED', 'PLACED'].includes(o.status)
  ).length;

  const isPreAuth = [
    'splash',
    'welcome',
    'terms',
    'privacy',
    'acceptance',
    'permissions',
    'onboarding',
    'login',
    'otp',
    'register',
    'documents',
    'verification_status',
    'approval',
    'setup',
  ].includes(currentScreen);

  const renderCurrentScreen = () => {
    switch (currentScreen) {
      // Pre-Auth
      case 'splash':
        return <SplashScreen />;
      case 'welcome':
        return <WelcomeScreen />;
      case 'terms':
      case 'privacy':
      case 'acceptance':
        return <TermsConditionsScreen />;
      case 'permissions':
        return <PermissionsScreen />;
      case 'onboarding':
        return <OnboardingScreen />;
      case 'login':
        return <LoginScreen />;
      case 'otp':
        return <OtpScreen />;
      case 'register':
        return <RegistrationScreen />;
      case 'documents':
        return <DocumentUploadScreen />;
      case 'verification_status':
        return <VerificationStatusScreen />;
      case 'approval':
        return <ApprovalScreen />;
      case 'setup':
        return <RestaurantSetupScreen />;

      // Main Section
      case 'dashboard':
        return <DashboardScreen />;
      case 'orders':
        return <OrdersScreen />;
      case 'menu':
        return <MenuScreen />;
      case 'analytics':
        return <AnalyticsScreen />;
      case 'offers':
        return <OffersScreen />;
      case 'settings':
        return <SettingsScreen />;

      // Business Tools
      case 'inventory':
        return <InventoryScreen />;
      case 'earnings':
        return <FinanceScreen />;
      case 'reviews':
        return <ReviewsScreen />;
      case 'profile':
        return <ProfileScreen />;
      case 'documents_compliance':
        return <DocumentsScreen />;
      case 'staff':
        return <StaffScreen />;
      case 'notifications_center':
        return <NotificationsScreen />;
      case 'support':
        return <SupportScreen />;
      case 'admin':
        return <AdminScreen />;

      default:
        return <DashboardScreen />;
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFBF0] text-[#1A1A1A] font-sans selection:bg-[#F5D77A] selection:text-[#1A1A1A] overflow-x-hidden flex flex-col">
      {/* Audio Permission Alert Banner (if browser blocked autoplay) */}
      {!isAudioUnlocked && (
        <div className="bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#B8860B] text-white px-4 py-2.5 text-xs flex items-center justify-between gap-2 shadow-xs shrink-0 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <VolumeX className="w-4 h-4 text-amber-100 animate-pulse shrink-0" />
            <span className="text-xs truncate">
              <strong>Audio Notice:</strong> Tap to enable kitchen order sound alerts.
            </span>
          </div>
          <button
            type="button"
            onClick={async () => {
              const ok = await unlockAudio();
              if (ok) {
                showToast('🔔 Order alert sound enabled!', 'success');
              }
            }}
            className="px-3 py-1 bg-white text-[#1A1A1A] font-bold rounded-lg hover:bg-amber-50 transition-colors shrink-0 text-xs shadow-xs cursor-pointer ml-1"
          >
            Enable Sound
          </button>
        </div>
      )}

      {/* Modals & Slide-overs */}
      <ToastContainer />
      <IncomingOrderModal />
      <OrderDetailModal />
      <RejectOrderModal />
      <NotificationsDrawer />
      <OfflineModal />
      <SignOutConfirmModal />
      <PermissionReminderDialog />
      <Sidebar />

      {/* Main Responsive Layout */}
      {isPreAuth ? (
        <div className="flex-1 overflow-y-auto bg-[#FFFBF0]">{renderCurrentScreen()}</div>
      ) : (
        <div className="flex-1 flex min-h-0 relative">
          {/* Desktop Left Persistent Sidebar (>= 1024px) */}
          <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white border-r border-[#EAE4D3] min-h-screen sticky top-0 h-screen z-20">
            {/* Desktop Brand Header */}
            <div className="p-5 flex items-center justify-between border-b border-[#EAE4D3] shrink-0">
              <div className="flex items-center gap-2.5">
                <img
                  src="/feedo-logo.png"
                  alt="FEEDO"
                  className="w-9 h-9 object-contain shrink-0"
                />
                <div>
                  <span className="text-xl font-black tracking-tight text-[#1A1A1A] font-heading block leading-none">
                    FEEDO
                  </span>
                  <span className="text-[10px] font-bold text-[#B8860B] tracking-wider uppercase">
                    Partner Portal
                  </span>
                </div>
              </div>
            </div>

            {/* Desktop Navigation Links */}
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {[
                { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
                { id: 'orders', label: 'Orders', icon: ShoppingBag, badge: activeOrdersCount > 0 ? activeOrdersCount : undefined },
                { id: 'menu', label: 'Menu & Dishes', icon: Utensils },
                { id: 'offers', label: 'Offers & Coupons', icon: TicketPercent },
                { id: 'analytics', label: 'Analytics & Sales', icon: BarChart3 },
                { id: 'earnings', label: 'Payouts & Earnings', icon: Wallet },
                { id: 'reviews', label: 'Customer Reviews', icon: Star },
                { id: 'profile', label: 'Store Profile', icon: Store },
                { id: 'settings', label: 'Kitchen Settings', icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                const isActive = currentScreen === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setScreen(item.id as ScreenName)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#D4AF37] text-white shadow-sm font-bold'
                        : 'text-[#5C5C5C] hover:bg-[#F8F5EC] hover:text-[#1A1A1A]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#8C8C8C]'}`} />
                    <span className="truncate">{item.label}</span>
                    {item.badge !== undefined && (
                      <span className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isActive ? 'bg-white text-[#B8860B]' : 'bg-rose-500 text-white'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Desktop Sidebar Bottom: Store Status & Logout */}
            <div className="p-3 border-t border-[#EAE4D3] bg-white shrink-0 space-y-2">
              <div className="flex items-center gap-2.5 p-2.5 bg-[#F8F5EC] rounded-xl border border-[#EAE4D3]">
                <div className="w-8 h-8 rounded-full bg-[#F5D77A]/40 border border-[#D4AF37] overflow-hidden shrink-0 flex items-center justify-center">
                  <Store className="w-4 h-4 text-[#B8860B]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-[#1A1A1A] truncate">
                    {restaurant.restaurantName || 'Lucky Family Restaurant'}
                  </p>
                  <p className="text-[10px] text-[#5C5C5C] truncate">
                    {currentUserRole}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSignOutModalOpen(true)}
                  title="Sign Out"
                  className="p-1.5 text-[#8C8C8C] hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </aside>

          {/* Main Area: Top Navbar + Scrollable Content + Mobile Bottom Nav */}
          <div className="flex-1 flex flex-col min-w-0 min-h-screen">
            <Navbar />
            <main className="flex-1 min-w-0 overflow-y-auto bg-[#FFFBF0]">
              <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 md:pb-8">
                {renderCurrentScreen()}
              </div>
            </main>
            <MobileBottomNav />
          </div>
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <MainAppContent />
    </AppProvider>
  );
}

export default App;
