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
  ArrowLeft,
} from 'lucide-react';

const MainAppContent: React.FC = () => {
  const [showIntroSplash, setShowIntroSplash] = React.useState(() => {
    try {
      return !window.location.hash.includes('access_token=');
    } catch {
      return true;
    }
  });
  const {
    currentScreen,
    setScreen,
    updateRestaurant,
    goBack,
    isAudioUnlocked,
    unlockAudio,
    showToast,
  } = useApp();

  React.useEffect(() => {
    const hash = typeof window !== 'undefined' && window.location.hash ? window.location.hash.replace(/^#/, '') : '';
    if (!hash.includes('access_token=')) return;
    const params = new URLSearchParams(hash);
    const accessToken = params.get('access_token');
    if (!accessToken) return;
    const parts = accessToken.split('.');
    if (parts.length !== 3) return;
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payloadJwt = JSON.parse(atob(base64));
      if (!payloadJwt?.email) return;
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      const meta = payloadJwt.user_metadata || {};
      const gEmail = payloadJwt.email as string;
      const gName = (meta.full_name || meta.name || gEmail.split('@')[0] || '') as string;

      localStorage.setItem('feedo_permissions_setup_done', 'true');
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
      const apiBase =
        (import.meta as any)?.env?.VITE_API_BASE_URL ||
        (isHttps ? `${window.location.origin}/api/v1` : `http://${host}:4000/api/v1`);

      fetch(`${apiBase}/auth/google-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: gEmail,
          fullName: gName,
          role: 'RESTAURANT_OWNER',
        }),
      })
        .then((r) => r.json())
        .then((json) => {
          const data = json?.data ?? json;
          if (data?.accessToken) {
            localStorage.setItem('feedo_restaurant_token', data.accessToken);
            if (data.refreshToken) localStorage.setItem('feedo_restaurant_refresh_token', data.refreshToken);
            window.dispatchEvent(new Event('feedo-restaurant-auth-changed'));
          }
          if (data?.restaurant) {
            updateRestaurant({
              id: data.restaurant.id,
              restaurantName: data.restaurant.name,
              ownerName: data.restaurant.ownerName || gName,
              ownerEmail: gEmail,
              ownerPhone: data.restaurant.ownerPhone || '',
              regStatus: data.restaurant.isApproved ? 'APPROVED' : 'UNDER_REVIEW',
            });
            setScreen(data.restaurant.isApproved ? 'dashboard' : 'verification_status');
            return;
          }
          updateRestaurant({
            ownerName: gName,
            ownerEmail: gEmail,
          });
          localStorage.setItem('feedo_rest_auth_view', 'register');
          sessionStorage.setItem('feedo_new_registration', 'true');
          setScreen('register');
        })
        .catch(() => {
          updateRestaurant({ ownerName: gName, ownerEmail: gEmail });
          localStorage.setItem('feedo_rest_auth_view', 'register');
          sessionStorage.setItem('feedo_new_registration', 'true');
          setScreen('register');
        });
    } catch {}
  }, [setScreen, updateRestaurant]);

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
    <div className="min-h-screen bg-[#FFFBF0] text-[#1A1A1A] font-sans selection:bg-[#F5D77A] selection:text-[#1A1A1A] overflow-x-clip flex flex-col">
      {showIntroSplash && <SplashScreen onComplete={() => setShowIntroSplash(false)} />}
      {/* Modals & Slide-overs */}
      <ToastContainer />
      <IncomingOrderModal />
      <OrderDetailModal />
      <RejectOrderModal />
      <NotificationsDrawer />
      <OfflineModal />
      <SignOutConfirmModal />
      <Sidebar />

      {/* Main Responsive Layout */}
      {isPreAuth ? (
        <div className="flex-1 overflow-y-auto bg-[#FFFBF0]">
          {!['splash', 'welcome', 'otp', 'register', 'documents', 'privacy', 'onboarding'].includes(currentScreen) && (
            <div className="max-w-3xl mx-auto px-4 pt-4">
              <button
                type="button"
                onClick={() => goBack(currentScreen === 'login' ? 'welcome' : 'login')}
                aria-label="Go Back"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F8F5EC] border border-[#EAE4D3] text-xs font-bold text-[#1A1A1A] shadow-2xs transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#B8860B]" />
                <span>Back</span>
              </button>
            </div>
          )}
          {renderCurrentScreen()}
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 relative">
          {/* Main Area: Top Navbar + Scrollable Content + Mobile Bottom Nav */}
          <div className="flex-1 flex flex-col min-w-0 min-h-screen">
            <Navbar />
            <main className="flex-1 min-w-0 overflow-y-auto bg-[#FFFBF0]">
              <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 md:pb-8">
                {currentScreen !== 'dashboard' &&
                  !['finance', 'notifications_center', 'support', 'reviews', 'staff'].includes(currentScreen) && (
                    <div className="mb-4">
                      <button
                        type="button"
                        onClick={() => goBack('dashboard')}
                        aria-label="Go Back"
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F8F5EC] border border-[#EAE4D3] text-xs font-bold text-[#1A1A1A] shadow-2xs transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4 text-[#B8860B]" />
                        <span>Back</span>
                      </button>
                    </div>
                  )}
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
